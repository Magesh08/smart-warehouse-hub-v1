#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# boulty-v1 Smart Warehouse Hub - Stop All Services (Bash)
# ═══════════════════════════════════════════════════════════════
# Usage: ./stop-all.sh [docker|local] [default|tools]
# Examples:
#   ./stop-all.sh                    # Docker mode, default profile
#   ./stop-all.sh docker tools       # Docker with tools profile
#   ./stop-all.sh local              # Local mode (no Docker)
# ═══════════════════════════════════════════════════════════════

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
NC='\033[0m'

MODE="docker"
PROFILE="default"

for arg in "$@"; do
    case $arg in
        docker|local) MODE="$arg" ;;
        default|tools) PROFILE="$arg" ;;
        -h|--help)
            echo "Usage: $0 [docker|local] [default|tools]"
            exit 0
            ;;
        *) echo "Unknown argument: $arg"; exit 1 ;;
    esac
done

log() { echo -e "${CYAN}[$(date '+%H:%M:%S')]${NC} $*"; }
ok()  { echo -e "  ${GREEN}✓${NC} $*"; }
warn(){ echo -e "  ${YELLOW}⚠${NC} $*"; }

echo -e "${CYAN}═══════════════════════════════════════════════════════${NC}"
echo -e "${CYAN}  Stopping boulty-v1 Smart Warehouse Services${NC}"
echo -e "${CYAN}═══════════════════════════════════════════════════════${NC}"
echo -e "  Mode: ${YELLOW}$MODE${NC}"
[[ "$MODE" == "docker" ]] && echo -e "  Profile: ${YELLOW}$PROFILE${NC}"
echo ""

if [[ "$MODE" == "docker" ]]; then
    log "Stopping Docker Compose services..."

    if docker compose version >/dev/null 2>&1; then
        COMPOSE_CMD="docker compose"
    else
        COMPOSE_CMD="docker-compose"
    fi

    ARGS=()
    [[ "$PROFILE" == "tools" ]] && ARGS+=(--profile tools)
    ARGS+=(down)

    log "Running: $COMPOSE_CMD ${ARGS[*]}"
    $COMPOSE_CMD "${ARGS[@]}"

    ok "All Docker services stopped"

else
    log "Stopping local services..."

    # Load env for port references
    if [[ -f "env/.env" ]]; then
        set -a
        source env/.env
        set +a
    fi

    # ─── Stop FastAPI ───
    log "Stopping FastAPI..."
    if [[ -f /tmp/boulty_fastapi.pid ]]; then
        PID=$(cat /tmp/boulty_fastapi.pid)
        if [[ "$PID" =~ ^[0-9]+$ ]]; then
            kill "$PID" 2>/dev/null && ok "FastAPI stopped (PID: $PID)" || warn "FastAPI process $PID not found"
        fi
        rm -f /tmp/boulty_fastapi.pid
    fi
    pkill -f "uvicorn backend.main:app" 2>/dev/null || true
    ok "FastAPI processes stopped"

    # ─── Stop Nginx ───
    log "Stopping Nginx..."
    if [[ -f /tmp/boulty_nginx.conf ]]; then
        nginx -c /tmp/boulty_nginx.conf -s quit 2>/dev/null && ok "Nginx quit signal sent" || true
    fi
    pkill -f "nginx.*boulty" 2>/dev/null || true
    ok "Nginx processes stopped"

    # ─── Stop PostgreSQL ───
    log "Stopping PostgreSQL..."
    PGDATA=".pgdata"
    if [[ -d "$PGDATA" ]]; then
        pg_ctl -D "$PGDATA" stop 2>/dev/null && ok "PostgreSQL stopped" || warn "PostgreSQL may not have been running"
    else
        warn "PostgreSQL data directory not found at $PGDATA"
    fi

    echo ""
    echo -e "${GREEN}═══════════════════════════════════════════════════════${NC}"
    echo -e "${GREEN}  ✅ All boulty-v1 services stopped${NC}"
    echo -e "${GREEN}═══════════════════════════════════════════════════════${NC}"
fi