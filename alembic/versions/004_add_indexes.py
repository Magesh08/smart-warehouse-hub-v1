"""Add performance indexes for frequently queried columns.

Revision ID: 004
Revises: 003
"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = "004"
down_revision = "003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    # ── inventory_items indexes ──
    if "inventory_items" in tables:
        # Check existing indexes
        existing_indexes = [idx['name'] for idx in inspector.get_indexes("inventory_items")]

        if "ix_inventory_items_status" not in existing_indexes:
            op.create_index("ix_inventory_items_status", "inventory_items", ["status"])
        if "ix_inventory_items_category" not in existing_indexes:
            op.create_index("ix_inventory_items_category", "inventory_items", ["category"])
        if "ix_inventory_items_rack_slot" not in existing_indexes:
            op.create_index("ix_inventory_items_rack_slot", "inventory_items", ["rack", "slot"])

    # ── orders indexes ──
    if "orders" in tables:
        existing_indexes = [idx['name'] for idx in inspector.get_indexes("orders")]

        if "ix_orders_status" not in existing_indexes:
            op.create_index("ix_orders_status", "orders", ["status"])
        if "ix_orders_assigned_robot" not in existing_indexes:
            op.create_index("ix_orders_assigned_robot", "orders", ["assigned_robot"])
        if "ix_orders_created_at" not in existing_indexes:
            op.create_index("ix_orders_created_at", "orders", ["created_at"])

    # ── pubsub_messages composite index for activity feed ──
    if "pubsub_messages" in tables:
        existing_indexes = [idx['name'] for idx in inspector.get_indexes("pubsub_messages")]

        if "ix_pubsub_messages_channel_published_at" not in existing_indexes:
            op.create_index(
                "ix_pubsub_messages_channel_published_at",
                "pubsub_messages",
                ["channel", "published_at"]
            )

    # ── order_items indexes ──
    if "order_items" in tables:
        existing_indexes = [idx['name'] for idx in inspector.get_indexes("order_items")]

        if "ix_order_items_sku" not in existing_indexes:
            op.create_index("ix_order_items_sku", "order_items", ["sku"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if "inventory_items" in tables:
        for idx_name in ["ix_inventory_items_status", "ix_inventory_items_category", "ix_inventory_items_rack_slot"]:
            try:
                op.drop_index(idx_name, "inventory_items")
            except Exception:
                pass

    if "orders" in tables:
        for idx_name in ["ix_orders_status", "ix_orders_assigned_robot", "ix_orders_created_at"]:
            try:
                op.drop_index(idx_name, "orders")
            except Exception:
                pass

    if "pubsub_messages" in tables:
        try:
            op.drop_index("ix_pubsub_messages_channel_published_at", "pubsub_messages")
        except Exception:
            pass

    if "order_items" in tables:
        try:
            op.drop_index("ix_order_items_sku", "order_items")
        except Exception:
            pass