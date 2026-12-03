"""
Fault Alerts router for Smart Warehouse: log, list, filter, acknowledge, resolve, and delete fault alerts
from robots, cameras, sensors, network, or system components.
"""
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.db import get_db
from backend.core.auth_utils import get_current_active_user
from backend.core.event_publisher import publish_event
from backend.models.warehouse_models import FaultAlertModel, FaultStatus, UserModel
from backend.models.warehouse_schemas import (
    FaultAlertCreate,
    FaultAlertResponse,
    FaultAlertStatusUpdate,
    FaultAlertUpdate,
)

router = APIRouter(prefix="/api/fault-alerts", tags=["fault-alerts"])


@router.get("", response_model=List[FaultAlertResponse])
async def list_fault_alerts(
    search: Optional[str] = None,
    source_type: Optional[str] = None,
    severity: Optional[str] = None,
    status_filter: Optional[str] = Query(None, alias="status"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    current_user: UserModel = Depends(get_current_active_user),
):
    """List fault alerts with optional search, source_type, severity, and status filters."""
    query = select(FaultAlertModel)

    if search:
        pattern = f"%{search}%"
        query = query.where(
            (FaultAlertModel.alert_code.ilike(pattern))
            | (FaultAlertModel.source_id.ilike(pattern))
            | (FaultAlertModel.title.ilike(pattern))
            | (FaultAlertModel.error_code.ilike(pattern))
            | (FaultAlertModel.location.ilike(pattern))
        )
    if source_type and source_type != "all":
        query = query.where(FaultAlertModel.source_type == source_type)
    if severity and severity != "all":
        query = query.where(FaultAlertModel.severity == severity)
    if status_filter and status_filter != "all":
        query = query.where(FaultAlertModel.status == status_filter)

    query = query.order_by(FaultAlertModel.created_at.desc()).limit(limit).offset(offset)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/stats")
async def get_fault_alert_stats(
    db: AsyncSession = Depends(get_db),
    current_user: UserModel = Depends(get_current_active_user),
):
    """Summary counts for fault alerts dashboard cards."""
    total = (await db.execute(select(func.count(FaultAlertModel.id)))).scalar() or 0
    open_count = (
        await db.execute(
            select(func.count(FaultAlertModel.id)).where(FaultAlertModel.status == FaultStatus.OPEN.value)
        )
    ).scalar() or 0
    acknowledged_count = (
        await db.execute(
            select(func.count(FaultAlertModel.id)).where(FaultAlertModel.status == FaultStatus.ACKNOWLEDGED.value)
        )
    ).scalar() or 0
    resolved_count = (
        await db.execute(
            select(func.count(FaultAlertModel.id)).where(FaultAlertModel.status == FaultStatus.RESOLVED.value)
        )
    ).scalar() or 0
    critical_count = (
        await db.execute(
            select(func.count(FaultAlertModel.id)).where(
                FaultAlertModel.severity == "critical",
                FaultAlertModel.status != FaultStatus.RESOLVED.value,
            )
        )
    ).scalar() or 0

    source_rows = (
        await db.execute(
            select(FaultAlertModel.source_type, func.count(FaultAlertModel.id)).group_by(FaultAlertModel.source_type)
        )
    ).all()

    return {
        "totalAlerts": total,
        "openCount": open_count,
        "acknowledgedCount": acknowledged_count,
        "resolvedCount": resolved_count,
        "criticalOpenCount": critical_count,
        "bySource": {row[0]: row[1] for row in source_rows},
    }


@router.post("", response_model=FaultAlertResponse, status_code=status.HTTP_201_CREATED)
async def create_fault_alert(
    payload: FaultAlertCreate,
    db: AsyncSession = Depends(get_db),
    current_user: UserModel = Depends(get_current_active_user),
):
    """Log a new fault alert from a robot, camera, sensor, network, or system component."""
    alert_code = payload.alert_code
    if not alert_code:
        max_id = (await db.execute(select(func.max(FaultAlertModel.id)))).scalar() or 0
        alert_code = f"FLT-{1001 + max_id}"

    existing = await db.execute(select(FaultAlertModel).where(FaultAlertModel.alert_code == alert_code))
    if existing.scalar_one_or_none():
        alert_code = f"FLT-{int(datetime.now(timezone.utc).timestamp())}"

    alert = FaultAlertModel(
        alert_code=alert_code,
        source_type=payload.source_type,
        source_id=payload.source_id,
        title=payload.title,
        description=payload.description,
        severity=payload.severity,
        status=FaultStatus.OPEN.value,
        location=payload.location,
        error_code=payload.error_code,
        extra_data=payload.extra_data or {},
    )
    db.add(alert)
    await db.commit()
    await db.refresh(alert)

    await publish_event(
        channel="warehouse/faults",
        event_type="fault_alert.created",
        payload=alert.to_dict(),
    )
    return alert


@router.patch("/{alert_id}", response_model=FaultAlertResponse)
async def update_fault_alert(
    alert_id: int,
    payload: FaultAlertUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: UserModel = Depends(get_current_active_user),
):
    """Update fault alert details."""
    result = await db.execute(select(FaultAlertModel).where(FaultAlertModel.id == alert_id))
    alert = result.scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=404, detail="Fault alert not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(alert, field, value)

    await db.commit()
    await db.refresh(alert)

    await publish_event(
        channel="warehouse/faults",
        event_type="fault_alert.updated",
        payload=alert.to_dict(),
    )
    return alert


@router.patch("/{alert_id}/status", response_model=FaultAlertResponse)
async def update_fault_alert_status(
    alert_id: int,
    payload: FaultAlertStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: UserModel = Depends(get_current_active_user),
):
    """Acknowledge, resolve, or reopen a fault alert."""
    result = await db.execute(select(FaultAlertModel).where(FaultAlertModel.id == alert_id))
    alert = result.scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=404, detail="Fault alert not found")

    alert.status = payload.status
    if payload.status == FaultStatus.RESOLVED.value:
        alert.resolved_by = payload.resolved_by or current_user.username
        alert.resolved_at = datetime.now(timezone.utc)
    elif payload.status == FaultStatus.OPEN.value:
        alert.resolved_by = None
        alert.resolved_at = None

    await db.commit()
    await db.refresh(alert)

    await publish_event(
        channel="warehouse/faults",
        event_type="fault_alert.updated",
        payload=alert.to_dict(),
    )
    return alert


@router.delete("/{alert_id}")
async def delete_fault_alert(
    alert_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: UserModel = Depends(get_current_active_user),
):
    """Delete a fault alert."""
    result = await db.execute(select(FaultAlertModel).where(FaultAlertModel.id == alert_id))
    alert = result.scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=404, detail="Fault alert not found")

    await db.delete(alert)
    await db.commit()

    await publish_event(
        channel="warehouse/faults",
        event_type="fault_alert.deleted",
        payload={"id": alert_id, "alertCode": alert.alert_code},
    )
    return {"deleted": True, "id": alert_id}
