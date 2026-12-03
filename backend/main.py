"""
boulty-v1 — FastAPI main application
"""
import asyncio
import logging
import sys
import time
from contextlib import asynccontextmanager

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from fastapi import FastAPI, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from backend.core.config import settings
from backend.db import get_db

# Add project root to path so `backend.*` imports work
sys.path.insert(0, ".")

from backend.routers.api_demo import router as demo_router
from backend.routers.pubsub import router as pubsub_router
from backend.routers.dashboard_ws import router as dashboard_ws_router
from backend.routers.inventory import router as inventory_router
from backend.routers.orders import router as orders_router
from backend.routers.auth import router as auth_router, user_router
from backend.routers.dashboard_api import router as dashboard_api_router
from backend.routers.warehouse_ws import router as warehouse_ws_router
from backend.routers.fault_alerts import router as fault_alerts_router
from backend.core.event_publisher import publisher_lifespan

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("boulty-v1")

from backend.core.uptime import get_uptime_seconds, get_uptime_human


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Combine event publisher lifespan with app lifespan
    async with publisher_lifespan(app):
        logger.info("🚀 boulty-v1 backend starting...")
        yield
        logger.info("🛑 boulty-v1 backend shutting down.")


app = FastAPI(
    title="boulty-v1 API",
    description="Local full-stack demo: FastAPI + Nginx + Redis PubSub",
    version="1.0.0",
    lifespan=lifespan,
)

# ── Custom OpenAPI schema to document WebSockets ──
from fastapi.openapi.utils import get_openapi

def custom_openapi():
    if app.openapi_schema:
        return app.openapi_schema
    openapi_schema = get_openapi(
        title=app.title,
        version=app.version,
        description=app.description,
        routes=app.routes,
    )
    
    # Enrich the auto-generated GET /ws/dashboard route with WebSocket upgrade information
    if "paths" in openapi_schema and "/ws/dashboard" in openapi_schema["paths"]:
        get_operation = openapi_schema["paths"]["/ws/dashboard"].get("get")
        if get_operation:
            get_operation["summary"] = "Dashboard WebSocket Connection & Info"
            get_operation["description"] = (
                "Establish a WebSocket connection (WS handshake) or query via HTTP GET to "
                "retrieve information about the WebSocket connection and expected message format.\n\n"
                "When upgrading to a WebSocket connection, the server will push backend health stats, "
                "Nginx networking stats, and database item counts every 5 seconds."
            )
            # Add 101 Switching Protocols response alongside the auto-generated 200/422 responses
            if "responses" not in get_operation:
                get_operation["responses"] = {}
            get_operation["responses"]["101"] = {
                "description": "Switching Protocols (WebSocket connection established successfully)"
            }
            
    app.openapi_schema = openapi_schema
    return app.openapi_schema

app.openapi = custom_openapi


# ── CORS (allow all origins for local dev) ──
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Process-Time", "X-Server"],
)


# ── Request timing middleware ──
@app.middleware("http")
async def add_process_time_header(request: Request, call_next):
    t0 = time.time()
    response = await call_next(request)
    elapsed = round((time.time() - t0) * 1000, 2)
    response.headers["X-Process-Time"] = f"{elapsed}ms"
    response.headers["X-Server"] = "boulty-v1"
    return response


# ── Mount routers ──
app.include_router(demo_router)
app.include_router(pubsub_router)
app.include_router(dashboard_ws_router)
app.include_router(auth_router)
app.include_router(user_router)
app.include_router(inventory_router)
app.include_router(orders_router)
app.include_router(dashboard_api_router)
app.include_router(warehouse_ws_router)
app.include_router(fault_alerts_router)


# ── Root health endpoint ──
@app.get("/api/health")
async def root_health(db: AsyncSession = Depends(get_db)):
    uptime = get_uptime_seconds()

    # Check database connectivity
    db_status = "ok"
    db_latency = 0
    try:
        t0 = time.time()
        await db.execute(select(1))
        db_latency = round((time.time() - t0) * 1000, 2)
    except Exception as e:
        db_status = "error"
        logger.warning(f"Database health check failed: {e}")

    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "service": "boulty-v1",
        "version": "1.0.0",
        "uptime_seconds": uptime,
        "uptime_human": get_uptime_human(uptime),
        "timestamp": time.time(),
        "database": {
            "status": db_status,
            "latency_ms": db_latency,
        },
    }


# ── Global exception handler ──
@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"success": False, "message": str(exc), "timestamp": time.time()},
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "backend.main:app",
        host=settings.FASTAPI_HOST,
        port=settings.FASTAPI_PORT,
        reload=settings.DEBUG,
        log_level=settings.LOG_LEVEL,
    )
