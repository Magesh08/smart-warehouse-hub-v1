"""Create fault_alerts table for robot, camera, sensor, network, and system issues.

Revision ID: 005
Revises: 004
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "005"
down_revision = "004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if "fault_alerts" not in tables:
        op.create_table(
            "fault_alerts",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("alert_code", sa.String(length=40), nullable=False),
            sa.Column("source_type", sa.String(length=30), nullable=False, server_default="robot"),
            sa.Column("source_id", sa.String(length=80), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("severity", sa.String(length=20), nullable=False, server_default="medium"),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="open"),
            sa.Column("location", sa.String(length=100), nullable=True),
            sa.Column("error_code", sa.String(length=60), nullable=True),
            sa.Column("resolved_by", sa.String(length=100), nullable=True),
            sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("extra_data", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default="{}"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("alert_code"),
        )
        op.create_index("ix_fault_alerts_alert_code", "fault_alerts", ["alert_code"])
        op.create_index("ix_fault_alerts_source_type", "fault_alerts", ["source_type"])
        op.create_index("ix_fault_alerts_severity", "fault_alerts", ["severity"])
        op.create_index("ix_fault_alerts_status", "fault_alerts", ["status"])
        op.create_index("ix_fault_alerts_created_at", "fault_alerts", ["created_at"])

        # Seed initial fault alerts
        op.execute(
            """
            INSERT INTO fault_alerts (alert_code, source_type, source_id, title, description, severity, status, location, error_code)
            VALUES
            ('FLT-1001', 'robot', 'AMR-02', 'LiDAR Obstacle Sensor Timeout', 'Front LiDAR scan frame delayed >350ms during aisle turn.', 'critical', 'open', 'Zone A - Aisle 2', 'ERR_LIDAR_TIMEOUT'),
            ('FLT-1002', 'camera', 'CAM-B2', 'Overhead Vision Feed Frame Drop', 'RTSP stream packet loss exceeded 12% on pallet inspection bay.', 'high', 'open', 'Dock Bay 2', 'CAM_FRAME_DROP'),
            ('FLT-1003', 'robot', 'AMR-04', 'Low Battery Threshold Warning', 'Battery voltage dropped below 22% while carrying payload for ORD-2044.', 'medium', 'acknowledged', 'Charging Corridor C', 'BAT_LOW_22'),
            ('FLT-1004', 'sensor', 'RFID-GATE-01', 'UHF RFID Portal Calibration Drift', 'Tag read rate dropped below 90% on outbound gate 1.', 'medium', 'open', 'Outbound Gate 1', 'RFID_READ_DEGRADED'),
            ('FLT-1005', 'network', 'AP-ZONE-C', 'Wi-Fi Roaming Handoff Spike', 'AMR telemetry latency spiked to 420ms during AP handoff.', 'low', 'resolved', 'Zone C - Rack C2', 'NET_ROAM_LATENCY'),
            ('FLT-1006', 'camera', 'CAM-D1', 'Depth Camera Auto-Exposure Fault', 'Glare from dock bay door caused depth map confidence <0.45.', 'high', 'acknowledged', 'Dock Bay 1', 'CAM_DEPTH_LOW_CONF');
            """
        )


def downgrade() -> None:
    op.drop_table("fault_alerts")
