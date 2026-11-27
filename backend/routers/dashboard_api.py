"""
Dashboard Router for Smart Warehouse: aggregates inventory, order, system status, and recent activity logs.
Optimized with single-query conditional aggregation.
"""
import time
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy import func, desc, case

from backend.db import get_db
from backend.core.auth_utils import get_current_active_user
from backend.models.warehouse_models import InventoryItemModel, InventoryStatus, OrderModel, OrderStatus, UserModel
from backend.models.db_models import PubSubMessageModel
from backend.models.warehouse_schemas import APIResponse
from backend.core.uptime import get_uptime_seconds, get_uptime_human

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("")
async def get_dashboard_summary(
    db: AsyncSession = Depends(get_db),
    current_user: UserModel = Depends(get_current_active_user),
):
    """Retrieve consolidated dashboard metrics using single queries with conditional aggregation."""
    # 1. Inventory Summary - single query with conditional counts
    inv_stats = await db.execute(
        select(
            func.count(InventoryItemModel.id).label("total"),
            func.count(case((InventoryItemModel.status == InventoryStatus.IN_STOCK.value, 1))).label("in_stock"),
            func.count(case((InventoryItemModel.status == InventoryStatus.LOW_STOCK.value, 1))).label("low_stock"),
            func.count(case((InventoryItemModel.status == InventoryStatus.OUT_OF_STOCK.value, 1))).label("out_of_stock"),
            func.count(func.distinct(InventoryItemModel.category)).label("categories"),
        )
    )
    inv = inv_stats.one()

    # 2. Orders Summary - single query with conditional counts
    order_stats = await db.execute(
        select(
            func.count(OrderModel.id).label("total"),
            func.count(case((OrderModel.status == OrderStatus.PENDING.value, 1))).label("pending"),
            func.count(case((OrderModel.status == OrderStatus.PICKING.value, 1))).label("picking"),
            func.count(case((OrderModel.status == OrderStatus.COMPLETED.value, 1))).label("completed"),
            func.count(case((OrderModel.status == OrderStatus.CANCELLED.value, 1))).label("cancelled"),
        )
    )
    ord = order_stats.one()

    # 3. Recent Activity (latest 10 pubsub logs) - single query
    activity_query = select(PubSubMessageModel).order_by(desc(PubSubMessageModel.published_at)).limit(10)
    activity_result = await db.execute(activity_query)
    raw_activities = activity_result.scalars().all()

    recent_activity = [
        {
            "id": m.id,
            "channel": m.channel,
            "message": m.message,
            "eventType": m.metadata_.get("event_type", "default"),
            "timestamp": m.published_at.isoformat() if m.published_at else None,
        }
        for m in raw_activities
    ]

    uptime = get_uptime_seconds()

    return APIResponse(
        success=True,
        data={
            "inventory": {
                "totalSkus": inv.total,
                "inStock": inv.in_stock,
                "lowStock": inv.low_stock,
                "outOfStock": inv.out_of_stock,
                "categoriesCount": inv.categories,
            },
            "orders": {
                "totalToday": ord.total,
                "pending": ord.pending,
                "picking": ord.picking,
                "completed": ord.completed,
                "cancelled": ord.cancelled,
            },
            "system": {
                "dbStatus": "ok",
                "uptimeSeconds": int(uptime),
                "uptimeHuman": get_uptime_human(uptime),
                "timestamp": time.time(),
            },
            "recent_activity": recent_activity,
        },
        message="Dashboard summary loaded successfully"
    )