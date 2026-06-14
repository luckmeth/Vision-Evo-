#!/usr/bin/env bash
# NexaMind Production Deploy Script
# Usage: ./tooling/scripts/deploy.sh [environment] [version]
# Example: ./tooling/scripts/deploy.sh production 1.2.0

set -euo pipefail

ENVIRONMENT=${1:-"staging"}
VERSION=${2:-"latest"}
NAMESPACE="nexamind"
HELM_RELEASE="nexamind"
CHART_PATH="./infra/helm/nexamind"

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🚀 NexaMind Deploy — env: $ENVIRONMENT, version: $VERSION"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# ─── Prerequisites ──────────────────────────────────────────────────────────────
command -v kubectl >/dev/null 2>&1 || { echo "❌ kubectl not found"; exit 1; }
command -v helm >/dev/null 2>&1    || { echo "❌ helm not found"; exit 1; }
command -v docker >/dev/null 2>&1  || { echo "❌ docker not found"; exit 1; }

# ─── Build + push images ────────────────────────────────────────────────────────
echo ""
echo "📦 Building Docker images..."

SERVICES=("api-gateway" "dashboard" "agent-orchestrator" "edge-collector")

for service in "${SERVICES[@]}"; do
  image="nexamind/${service}:${VERSION}"
  echo "  Building $image..."
  if [ "$service" = "edge-collector" ]; then
    # Edge collector deploys via Wrangler, not Docker
    echo "  → edge-collector: deploying via Wrangler..."
    (cd apps/edge-collector && npx wrangler deploy --env "$ENVIRONMENT") &
  else
    docker build -t "$image" \
      --build-arg BUILD_ENV="$ENVIRONMENT" \
      -f "infra/docker/Dockerfile.${service}" \
      .
    docker push "$image"
    echo "  ✓ Pushed $image"
  fi
done

wait
echo "✓ All images built and pushed"

# ─── Helm deploy ────────────────────────────────────────────────────────────────
echo ""
echo "⎈  Deploying Helm chart..."

helm dependency update "$CHART_PATH"

helm upgrade --install "$HELM_RELEASE" "$CHART_PATH" \
  --namespace "$NAMESPACE" \
  --create-namespace \
  --set "image.tag=${VERSION}" \
  --set "config.environment=${ENVIRONMENT}" \
  --values "${CHART_PATH}/values.yaml" \
  --values "${CHART_PATH}/values.${ENVIRONMENT}.yaml" \
  --atomic \
  --timeout 5m \
  --wait

echo "✓ Helm release deployed"

# ─── Run migrations ─────────────────────────────────────────────────────────────
echo ""
echo "🗄️  Running database migrations..."
kubectl exec -n "$NAMESPACE" \
  deployment/api-gateway -- \
  npm run db:migrate

echo "✓ Migrations complete"

# ─── Verify deployment ──────────────────────────────────────────────────────────
echo ""
echo "🔍 Verifying pods..."
kubectl rollout status deployment/api-gateway -n "$NAMESPACE" --timeout=120s
kubectl rollout status deployment/dashboard -n "$NAMESPACE" --timeout=120s
kubectl rollout status deployment/agent-orchestrator -n "$NAMESPACE" --timeout=120s

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ Deploy complete!"
echo "   Dashboard: https://app.nexamind.io"
echo "   API:       https://api.nexamind.io"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
