#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# NexaMind Local Dev Bootstrap
# Usage: ./dev.sh [--reset]
#   --reset  wipe Docker volumes and re-seed (fresh start)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

RESET=${1:-""}
ROOT="$(cd "$(dirname "$0")" && pwd)"
COMPOSE="$ROOT/infra/docker/docker-compose.yml"

log()  { echo -e "\033[36m[dev]\033[0m $*"; }
ok()   { echo -e "\033[32m[ok]\033[0m $*"; }
warn() { echo -e "\033[33m[warn]\033[0m $*"; }

# ── Prerequisites ──────────────────────────────────────────────────────────────
for cmd in docker node npm; do
  command -v "$cmd" &>/dev/null || { echo "❌ $cmd not found"; exit 1; }
done

# ── Optional reset ─────────────────────────────────────────────────────────────
if [ "$RESET" = "--reset" ]; then
  warn "Resetting Docker volumes..."
  docker compose -f "$COMPOSE" down -v --remove-orphans 2>/dev/null || true
fi

# ── Start infrastructure (postgres + redis only for local dev) ─────────────────
log "Starting PostgreSQL + Redis..."
docker compose -f "$COMPOSE" up -d postgres redis

log "Waiting for PostgreSQL to be ready..."
until docker compose -f "$COMPOSE" exec -T postgres pg_isready -U nexamind -q; do
  sleep 1
done
ok "PostgreSQL ready"

until docker compose -f "$COMPOSE" exec -T redis redis-cli ping | grep -q PONG; do
  sleep 1
done
ok "Redis ready"

# ── Install dependencies ───────────────────────────────────────────────────────
log "Installing dependencies..."
cd "$ROOT" && npm install --silent

# ── Seed database ──────────────────────────────────────────────────────────────
log "Running database seed..."
cd "$ROOT/apps/api-gateway"
npx tsx src/db/seed.ts 2>/dev/null && ok "Database seeded" || warn "Seed skipped (already seeded)"

# ── Start API gateway + dashboard concurrently ─────────────────────────────────
log "Starting API gateway on :4000 and dashboard on :3001..."
echo ""
echo "┌─────────────────────────────────────────────────────┐"
echo "│  NexaMind Dev Stack                                 │"
echo "│                                                     │"
echo "│  Dashboard: http://localhost:3001                   │"
echo "│  API:       http://localhost:4000                   │"
echo "│  Kafka UI:  http://localhost:8080                   │"
echo "│                                                     │"
echo "│  Login: demo@nexamind.io / demo                     │"
echo "└─────────────────────────────────────────────────────┘"
echo ""

cd "$ROOT"
npm run dev 2>&1
