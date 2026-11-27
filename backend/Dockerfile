# boulty-v1 Backend Dockerfile
# Multi-stage: builder -> runtime

# ═══════════════════════════════════════════
# Builder Stage - Install dependencies
# ═══════════════════════════════════════════
FROM python:3.12-slim AS builder

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Create app directory
WORKDIR /app

# Copy requirements first for better caching
COPY requirements.txt .
COPY alembic.ini .
COPY alembic/ ./alembic/

# Install Python dependencies
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy source code
COPY backend/ ./backend/

# ═══════════════════════════════════════════
# Runtime Stage
# ═══════════════════════════════════════════
FROM python:3.12-slim AS runtime

# Install runtime dependencies only
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN groupadd -r boulty && useradd -r -g boulty boulty

# Create app directory
WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /usr/local/lib/python3.12/site-packages /usr/local/lib/python3.12/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# Copy application code
COPY --from=builder /app/backend ./backend
COPY --from=builder /app/alembic.ini .
COPY --from=builder /app/alembic ./alembic
COPY --from=builder /app/requirements.txt .

# Copy env template
COPY env/.env.example ./env/.env.example

# Set ownership
RUN chown -R boulty:boulty /app

# Switch to non-root user
USER boulty

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8000/api/health || exit 1

# Default command (overridden by docker-compose)
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]