# boulty-v1 — Smart Warehouse Hub

A full-stack warehouse management system with real-time dashboard, inventory tracking, order management, and MQTT-based pub/sub messaging.

## 🏗️ Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Browser   │────▶│    Nginx    │────▶│  FastAPI    │
│  (React)    │     │  :8080      │     │  :8000      │
└─────────────┘     └─────────────┘     └──────┬──────┘
                                               │
                    ┌─────────────┐     ┌──────▼──────┐
                    │   MQTT      │◀────│ PostgreSQL  │
                    │  (HiveMQ)   │     │  :5432      │
                    └─────────────┘     └─────────────┘
```

## 🚀 Quick Start with Docker (Recommended)

### Prerequisites
- [Docker](https://docs.docker.com/get-docker/) 24+
- [Docker Compose](https://docs.docker.com/compose/install/) 2.20+

### 1. Clone & Configure
```bash
git clone <your-repo>
cd smart-warehouse-hub-v1

# Copy environment template and edit if needed
cp env/.env.example .env
```

### 2. Start All Services
```bash
# Start core services (postgres, backend, nginx, frontend)
docker-compose up -d --build

# Or start with optional tools (pgAdmin, Redis)
docker-compose --profile tools up -d --build
```

### 3. Access the Application
| Service | URL |
|---------|-----|
| **Smart Warehouse App** | http://localhost:8080/smartwarehouseapp/ |
| **API Documentation** | http://localhost:8000/docs |
| **Health Check** | http://localhost:8000/api/health |
| **pgAdmin** (optional) | http://localhost:5050 |

### Default Login
| Username | Password | Role |
|----------|----------|------|
| `admin` | `admin123` | Admin |
| `operator` | `operator123` | Operator |

---

## 🛠️ Development Setup (Manual)

### Backend
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Set environment variables or copy env/.env.example
export POSTGRES_PASSWORD=your_password
alembic upgrade head
uvicorn main:app --reload --port 8000
```

### Frontend
```bash
cd frontend/smart-warehouse-hub
npm install
npm run dev  # Runs on http://localhost:5173
```

---

## 📦 Services Overview

| Service | Technology | Port | Description |
|---------|------------|------|-------------|
| **Frontend** | React 18 + Vite + TypeScript | 8080 (via Nginx) | Dashboard UI with real-time updates |
| **Nginx** | Nginx Alpine | 8080 | Reverse proxy, static files, WebSocket proxy |
| **Backend** | FastAPI + SQLAlchemy 2.0 | 8000 | REST API, WebSocket, Auth |
| **PostgreSQL** | Postgres 15 Alpine | 5435 | Primary database |
| **MQTT** | HiveMQ Cloud | 1883/8000 | Real-time pub/sub (external) |
| **pgAdmin** | pgAdmin4 | 5050 | Database management (optional) |
| **Redis** | Redis 7 Alpine | 6379 | Caching (optional) |

---

## 🔧 Configuration

All configuration is in `.env` (for Docker) or `env/.env` (for manual setup):

```env
# Database
POSTGRES_USER=boulty
POSTGRES_PASSWORD=changeme123
POSTGRES_DB=boulty_db
POSTGRES_PORT=5435

# Backend
FASTAPI_PORT=8000
DEBUG=false
SECRET_KEY=your-secret-key-here

# Nginx
NGINX_PORT=8080

# MQTT (uses public HiveMQ broker)
MQTT_BROKER_HOST=broker.hivemq.com
MQTT_BROKER_PORT=1883
```

---

## 📁 Project Structure

```
smart-warehouse-hub-v1/
├── backend/                    # FastAPI application
│   ├── core/                   # Config, auth, event publishing
│   ├── db/                     # Database engine, session
│   ├── models/                 # SQLAlchemy models, Pydantic schemas
│   ├── routers/                # API endpoints
│   └── Dockerfile
├── frontend/
│   └── smart-warehouse-hub/    # React + Vite + TypeScript
│       ├── src/
│       │   ├── components/     # UI components (shadcn/ui)
│       │   ├── hooks/          # React Query hooks
│       │   ├── pages/          # Page components
│       │   └── api/            # API client
│       ├── Dockerfile
│       └── nginx.conf
├── nginx/
│   └── nginx.conf              # Reverse proxy config
├── alembic/                    # Database migrations
├── env/                        # Environment templates
├── docker-compose.yml
├── .env                        # Docker environment (gitignored)
├── .dockerignore
└── README.md
```

---

## 🎯 Key Features

- **Real-time Dashboard** — WebSocket push every 5 seconds
- **Inventory Management** — CRUD, categories, stock levels, location tracking
- **Order Management** — Create orders, assign robots, track progress
- **Authentication** — JWT-based with roles (admin, operator, viewer)
- **MQTT Pub/Sub** — Real-time event broadcasting via HiveMQ
- **Optimistic UI Updates** — Instant feedback on mutations
- **Resilient WebSockets** — Exponential backoff reconnection

---

## 📚 API Documentation

Once running, visit:
- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

### Main Endpoints
```
POST   /api/auth/login           # Login
GET    /api/inventory            # List inventory (paginated)
GET    /api/inventory/skus       # Lightweight SKU list
POST   /api/inventory            # Create item
PATCH  /api/inventory/{id}       # Update item
DELETE /api/inventory/{id}       # Delete item
GET    /api/orders               # List orders
POST   /api/orders               # Create order
PATCH  /api/orders/{id}/status   # Update order status
GET    /api/dashboard            # Aggregated dashboard data
WS     /ws/dashboard             # Real-time dashboard updates
WS     /ws/warehouse             # Warehouse event stream
```

---

## 🛑 Stopping Services

```bash
# Stop all services
docker-compose down

# Stop and remove volumes (database data!)
docker-compose down -v

# View logs
docker-compose logs -f backend
docker-compose logs -f nginx
```

---

## 🔍 Troubleshooting

| Issue | Solution |
|-------|----------|
| `port already in use` | Change ports in `.env` or stop conflicting services |
| `database connection failed` | Ensure PostgreSQL is healthy: `docker-compose logs postgres` |
| `alembic upgrade failed` | Check DB credentials in `.env`, ensure postgres is ready |
| `frontend not loading` | Check nginx logs: `docker-compose logs nginx` |
| `WebSocket not connecting` | Ensure nginx config has WebSocket upgrade headers |

---

## 📖 Documentation

- [Architecture Deep Dive](architecture.md)
- [Environment Variables](env/README.md)
- [Frontend README](frontend/smart-warehouse-hub/README.md)

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests: `docker-compose exec backend pytest`
5. Submit a PR

---

## 📄 License

MIT License - feel free to use for your own projects!