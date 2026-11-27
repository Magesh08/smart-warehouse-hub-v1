#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# boulty-v1 Smart Warehouse Hub - Start All Services (Bash)
# ═══════════════════════════════════════════════════════════════
# Usage: ./start-all.sh [docker|local] [default|tools] [--build] [--detach] [--no-browser]
# Examples:
#   ./start-all.sh                    # Docker mode, default profile
#   ./start-all.sh docker tools       # Docker with pgAdmin & Redis
#   ./start-all.sh local              # Local mode (no Docker)
#   ./start-all.sh docker --build     # Docker with rebuild
#   ./start-all.sh docker --detach    # Docker in background
# ═══════════════════════════════════════════════════════════════

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
GRAY='\033[0;90m'
NC='\033[0m' # No Color

MODE="docker"
PROFILE="default"
BUILD=false
DETACH=false
NO_BROWSER=false

# Parse arguments
for arg in "$@"; do
    case $arg in
        docker|local) MODE="$arg" ;;
        default|tools) PROFILE="$arg" ;;
        --build) BUILD=true ;;
        --detach) DETACH=true ;;
        --no-browser) NO_BROWSER=true ;;
        -h|--help)
            echo "Usage: $0 [docker|local] [default|tools] [--build] [--detach] [--no-browser]"
            exit 0
            ;;
        *) echo "Unknown argument: $arg"; exit 1 ;;
    esac
done

log()    { echo -e "${CYAN}[$(date '+%H:%M:%S')]${NC} $*"; }
ok()     { echo -e "  ${GREEN}✓${NC} $*"; }
warn()   { echo -e "  ${YELLOW}⚠${NC} $*"; }
err()    { echo -e "  ${RED}✗${NC} $*"; }

check_cmd() {
    if command -v "$1" >/dev/null 2>&1; then
        ok "$2 found: $(command -v "$1")"
        return 0
    else
        err "$2 not found in PATH"
        return 1
    fi
}

load_env() {
    if [[ -f "env/.env" ]]; then
        log "Loading environment from env/.env..."
        set -a
        source env/.env
        set +a
        ok "Environment loaded"
    else
        err "env/.env not found! Copy env/.env.example to env/.env"
        exit 1
    fi
}

# ═══════════════════════════════════════════════════════════════
# DOCKER MODE
# ═══════════════════════════════════════════════════════════════

start_docker() {
    log "Starting services via Docker Compose..."

    check_cmd docker "Docker" || exit 1
    if ! docker compose version >/dev/null 2>&1; then
        check_cmd docker-compose "Docker Compose" || exit 1
        COMPOSE_CMD="docker-compose"
    else
        COMPOSE_CMD="docker compose"
    fi

    if [[ ! -f "docker-compose.yml" ]]; then
        err "docker-compose.yml not found"
        exit 1
    fi

    ARGS=()
    [[ "$PROFILE" == "tools" ]] && ARGS+=(--profile tools)
    ARGS+=(up)
    $BUILD && ARGS+=(--build)
    $DETACH && ARGS+=(-d)

    log "Running: $COMPOSE_CMD ${ARGS[*]}"
    $COMPOSE_CMD "${ARGS[@]}"

    if $DETACH && ! $NO_BROWSER; then
        sleep 5
        NGINX_PORT="${NGINX_PORT:-8080}"
        log "Opening browser at http://localhost:${NGINX_PORT}/smartwarehousedata/"
        if command -v xdg-open >/dev/null; then xdg-open "http://localhost:${NGINX_PORT}/smartwarehousedata/"
        elif command -v open >/dev/null; then open "http://localhost:${NGINX_PORT}/smartwarehousedata/"
        fi
    fi
}

# ═══════════════════════════════════════════════════════════════
# LOCAL MODE (No Docker)
# ═══════════════════════════════════════════════════════════════

start_local() {
    log "Starting services locally (no Docker)..."
    load_env

    # Check prerequisites
    local all_ok=true
    for cmd in python3 pip3 node npm nginx psql; do
        check_cmd "$cmd" "$cmd" || all_ok=false
    done
    $all_ok || { err "Missing prerequisites. Install them or use docker mode"; exit 1; }

    # ─── Python venv ───
    if [[ ! -d ".venv" ]]; then
        log "Creating Python virtual environment..."
        python3 -m venv .venv
    fi
    log "Installing Python dependencies..."
    .venv/bin/pip install -q -r requirements.txt
    ok "Python deps installed"

    # ─── PostgreSQL ───
    log "Starting PostgreSQL..."
    PGDATA=".pgdata"
    PGPORT="${POSTGRES_PORT:-5432}"
    PGUSER="${POSTGRES_USER:-boulty}"
    PGDB="${POSTGRES_DB:-boulty_db}"
    PGPASSWORD="${POSTGRES_PASSWORD:-changeme123}"

    if [[ ! -d "$PGDATA" ]]; then
        log "Initializing PostgreSQL data directory..."
        initdb -D "$PGDATA"
    fi

    if ! pg_ctl -D "$PGDATA" status >/dev/null 2>&1; then
        log "Starting PostgreSQL on port $PGPORT..."
        pg_ctl -D "$PGDATA" -l /tmp/boulty_pg.log -o "-p $PGPORT" start
        sleep 3
    fi
    ok "PostgreSQL running on port $PGPORT"

    export PGPASSWORD
    createdb -p "$PGPORT" -U "$PGUSER" "$PGDB" 2>/dev/null || warn "Database may already exist"
    .venv/bin/alembic upgrade head
    ok "Migrations applied"

    # ─── FastAPI Backend ───
    log "Starting FastAPI backend on port ${FASTAPI_PORT:-8000}..."
    pkill -f "uvicorn backend.main:app" 2>/dev/null || true
    sleep 1

    export PYTHONPATH="$SCRIPT_DIR"
    nohup .venv/bin/uvicorn backend.main:app \
        --host "${FASTAPI_HOST:-0.0.0.0}" \
        --port "${FASTAPI_PORT:-8000}" \
        --log-level "${LOG_LEVEL:-info}" \
        > /tmp/boulty_fastapi.log 2>&1 &
    echo $! > /tmp/boulty_fastapi.pid
    ok "FastAPI started (PID: $!)"
    sleep 3

    # ─── Frontend Build ───
    log "Building React frontend..."
    (
        cd "$SCRIPT_DIR/frontend/smart-warehouse-hub"
        [[ ! -d node_modules ]] && { log "Installing npm dependencies..."; npm install --silent; }
        npm run build --silent
    )
    ok "Frontend built → dist/"

    # ─── Nginx ───
    log "Starting Nginx on port ${NGINX_PORT:-8080}..."
    NGINX_CONF="$SCRIPT_DIR/nginx/nginx.conf"
    TEMP_CONF="/tmp/boulty_nginx.conf"
    FRONTEND_PATH="$SCRIPT_DIR/frontend"

    # Fix frontend path for nginx (use forward slashes)
    FRONTEND_PATH_UNIX="${FRONTEND_PATH//\\//}"
    sed "s|FRONTEND_PATH|${FRONTEND_PATH_UNIX}|g" "$NGINX_CONF" > "$TEMP_CONF"

    pkill -f "nginx.*boulty_nginx.conf" 2>/dev/null || true
    sleep 1
    nginx -c "$TEMP_CONF"
    ok "Nginx started on port ${NGINX_PORT:-8080}"

    # ─── Summary ───
    echo ""
    echo -e "${GREEN}═══════════════════════════════════════════════════════${NC}"
    echo -e "${GREEN}  ✅ boulty-v1 Smart Warehouse is running!${NC}"
    echo -e "${GREEN}═══════════════════════════════════════════════════════${NC}"
    echo "  Smart Warehouse App  → http://localhost:${NGINX_PORT:-8080}/smartwarehouseapp/"
    echo "  Smart Warehouse Data → http://localhost:${NGINX_PORT:-8080}/smartwarehousedata/"
    echo "  FastAPI (API)        → http://localhost:${FASTAPI_PORT:-8000}"
    echo "  API Docs (Swagger)   → http://localhost:${FASTAPI_PORT:-8000}/docs"
    echo "  PostgreSQL           → localhost:${PGPORT} (user: ${PGUSER}, db: ${PGDB})"
    echo ""
    echo -e "${GRAY}  Logs:${NC}"
    echo -e "${GRAY}    FastAPI: /tmp/boulty_fastapi.log${NC}"
    echo -e "${GRAY}    Nginx:   /tmp/boulty_nginx_access.log${NC}"
    echo -e "${GRAY}    PostgreSQL: /tmp/boulty_pg.log${NC}"
    echo ""
    echo -e "${GRAY}  Stop all services: ./stop-all.sh${NC}"

    if ! $NO_BROWSER; then
        log "Opening browser..."
        if command -v xdg-open >/dev/null; then xdg-open "http://localhost:${NGINX_PORT:-8080}/smartwarehousedata/"
        elif command -v open >/dev/null; then open "http://localhost:${NGINX_PORT:-8080}/smartwarehousedata/"
        fi
    fi
}

# ═══════════════════════════════════════════════════════════════
# MAIN
# ═══════════════════════════════════════════════════════════════

echo -e "${CYAN}═══════════════════════════════════════════════════════${NC}"
echo -e "${CYAN}  boulty-v1 Smart Warehouse Hub - Service Starter${NC}"
echo -e "${CYAN}═══════════════════════════════════════════════════════${NC}"
echo -e "  Mode: ${YELLOW}$MODE${NC}"
[[ "$MODE" == "docker" ]] && echo -e "  Profile: ${YELLOW}$PROFILE${NC}"
echo ""

if [[ "$MODE" == "docker" ]]; then
    start_docker
else
    start_local
fi