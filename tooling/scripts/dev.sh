#!/usr/bin/env bash
# Start all NexaMind services for local development
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo "🚀 Starting NexaMind development environment..."

# Check .env.local exists
if [ ! -f "$ROOT_DIR/.env.local" ]; then
  echo "⚠️  .env.local not found. Copying from .env.example..."
  cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env.local"
  echo "✅ Created .env.local — update API keys before using AI features."
fi

# Start Docker services
echo "🐳 Starting Docker services (PostgreSQL, Redis, Kafka)..."
docker compose -f "$ROOT_DIR/infra/docker/docker-compose.yml" up -d postgres redis zookeeper kafka

# Wait for postgres
echo "⏳ Waiting for PostgreSQL..."
until docker exec nexamind-postgres pg_isready -U nexamind > /dev/null 2>&1; do
  sleep 1
done
echo "✅ PostgreSQL ready"

# Run migrations
echo "🗄️  Running database migrations..."
cd "$ROOT_DIR/apps/api-gateway" && npm run db:migrate

# Start all workspaces in dev mode
echo "🔧 Starting all services..."
cd "$ROOT_DIR" && npm run dev
