# boulty-v1 Frontend Dockerfile
# Multi-stage: builder -> production

# ═══════════════════════════════════════════
# Builder Stage - Build the React app
# ═══════════════════════════════════════════
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files first for better caching
COPY package*.json ./

# Install dependencies
RUN npm ci --silent

# Copy source code
COPY . .

# Build argument for API base URL
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

# Build the app
RUN npm run build

# ═══════════════════════════════════════════
# Production Stage - Serve with nginx (optional)
# ═══════════════════════════════════════════
FROM nginx:alpine AS production

# Copy built assets
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx config for SPA routing
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]