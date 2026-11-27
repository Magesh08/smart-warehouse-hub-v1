"""
Persistent MQTT Event Publisher for Smart Warehouse.

Uses a single long-lived MQTT connection with an async queue for publishing,
eliminating per-event connection overhead.
"""
import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import Optional

import aiomqtt
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.config import settings
from backend.models.db_models import PubSubMessageModel

logger = logging.getLogger("event_publisher")


@dataclass
class PublishTask:
    """Represents a pending publish task."""
    channel: str
    event_type: str
    data: dict
    db: AsyncSession
    record_id: Optional[int] = None


class EventPublisher:
    """
    Persistent MQTT publisher with background worker.

    - Single connection reused for all publishes
    - Async queue decouples DB persistence from network I/O
    - Automatic reconnection on connection loss
    - Graceful shutdown with queue drain
    """

    def __init__(self):
        self._client: Optional[aiomqtt.Client] = None
        self._queue: asyncio.Queue[PublishTask] = asyncio.Queue()
        self._worker_task: Optional[asyncio.Task] = None
        self._running = False
        self._reconnect_delay = 1.0
        self._max_reconnect_delay = 30.0

    async def start(self):
        """Start the publisher background worker."""
        if self._running:
            return
        self._running = True
        self._worker_task = asyncio.create_task(self._worker_loop())
        logger.info("Event publisher started")

    async def stop(self):
        """Stop the publisher, draining the queue first."""
        if not self._running:
            return
        self._running = False

        # Wait for queue to drain (with timeout)
        try:
            await asyncio.wait_for(self._queue.join(), timeout=10.0)
        except asyncio.TimeoutError:
            logger.warning("Event publisher shutdown: queue not fully drained after 10s")

        if self._worker_task:
            self._worker_task.cancel()
            try:
                await self._worker_task
            except asyncio.CancelledError:
                pass

        if self._client:
            try:
                await self._client.__aexit__(None, None, None)
            except Exception as e:
                logger.debug(f"Error closing MQTT client: {e}")

        logger.info("Event publisher stopped")

    async def publish(self, channel: str, event_type: str, data: dict, db: AsyncSession):
        """
        Persist event to DB and queue for async MQTT publish.

        This returns immediately after DB persistence; MQTT publish happens in background.
        """
        # 1. Save to pubsub_messages table
        record = PubSubMessageModel(
            channel=channel,
            message=json.dumps(data),
            metadata_={"event_type": event_type}
        )
        db.add(record)
        await db.flush()
        await db.refresh(record)

        # 2. Queue for background MQTT publish
        task = PublishTask(
            channel=channel,
            event_type=event_type,
            data=data,
            db=db,
            record_id=record.id
        )
        await self._queue.put(task)

    async def _worker_loop(self):
        """Background worker: maintains connection and processes publish queue."""
        while self._running:
            try:
                await self._maintain_connection()
                await self._process_queue()
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Event publisher worker error: {e}", exc_info=True)
                await asyncio.sleep(self._reconnect_delay)
                self._reconnect_delay = min(self._reconnect_delay * 2, self._max_reconnect_delay)

    async def _maintain_connection(self):
        """Ensure MQTT connection is alive, reconnect if needed."""
        if self._client is not None:
            # Check if connection is still alive by trying a ping
            try:
                # aiomqtt doesn't expose ping directly; we'll catch publish failures
                return
            except Exception:
                logger.warning("MQTT connection appears dead, will reconnect")
                await self._close_client()

        # Establish new connection
        logger.info(f"Connecting to MQTT broker at {settings.MQTT_BROKER_HOST}:{settings.MQTT_BROKER_PORT}")
        self._client = aiomqtt.Client(settings.MQTT_BROKER_HOST, settings.MQTT_BROKER_PORT)
        await self._client.__aenter__()
        self._reconnect_delay = 1.0  # Reset on successful connection
        logger.info("MQTT connection established")

    async def _close_client(self):
        """Close the MQTT client if open."""
        if self._client:
            try:
                await self._client.__aexit__(None, None, None)
            except Exception as e:
                logger.debug(f"Error closing MQTT client: {e}")
            self._client = None

    async def _process_queue(self):
        """Process publish tasks from the queue."""
        if not self._client:
            return

        try:
            # Process multiple tasks in a batch (up to 10 at a time)
            tasks = []
            for _ in range(10):
                try:
                    task = self._queue.get_nowait()
                    tasks.append(task)
                except asyncio.QueueEmpty:
                    break

            if not tasks:
                await asyncio.sleep(0.1)
                return

            for task in tasks:
                try:
                    envelope = {
                        "type": task.event_type,
                        "channel": task.channel,
                        "data": {
                            "id": task.record_id,
                            "text": json.dumps(task.data),
                            "metadata": {"event_type": task.event_type},
                            "published_at": time.time(),  # Use current time for real-time feel
                        },
                        "timestamp": time.time(),
                    }
                    await self._client.publish(task.channel, payload=json.dumps(envelope))
                    self._queue.task_done()
                except Exception as e:
                    logger.error(f"Failed to publish MQTT event: {e}")
                    # Re-queue for retry
                    await self._queue.put(task)
                    # Trigger reconnection
                    await self._close_client()
                    break

        except Exception as e:
            logger.error(f"Queue processing error: {e}")
            await asyncio.sleep(0.5)


# Global publisher instance
publisher = EventPublisher()


@asynccontextmanager
async def publisher_lifespan(app):
    """FastAPI lifespan handler for the event publisher."""
    await publisher.start()
    try:
        yield
    finally:
        await publisher.stop()


# Backward-compatible function for existing code
async def publish_event(channel: str, event_type: str, data: dict, db: AsyncSession):
    """Legacy function - delegates to persistent publisher."""
    await publisher.publish(channel, event_type, data, db)