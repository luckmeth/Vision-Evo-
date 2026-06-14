"""
Rollback Watchdog

Monitors KPIs for active canary deployments and triggers auto-rollback
if any metric degrades beyond threshold.

Runs as a background asyncio task inside the FastAPI server.
"""

import asyncio
import logging
from datetime import datetime
from typing import Any

import httpx

from .config import settings

logger = logging.getLogger("nexamind.watchdog")

# KPI thresholds — change > N% in bad direction triggers rollback
DEGRADATION_THRESHOLDS = {
    "error_rate": 0.05,      # 5% increase
    "bounce_rate": 0.08,     # 8% increase
    "lcp_ms": 0.15,          # 15% increase (worse perf)
    "cls": 0.20,             # 20% increase
    "conversion_rate": 0.05, # 5% decrease
    "revenue_per_session": 0.05,
}

WORSE_METRICS = {"error_rate", "bounce_rate", "lcp_ms", "cls", "fid_ms", "ttfb_ms"}


class RollbackWatchdog:
    def __init__(self) -> None:
        self._running = False
        self._task: asyncio.Task | None = None

    def start(self) -> None:
        self._running = True
        self._task = asyncio.create_task(self._watch_loop())
        logger.info("Rollback watchdog started")

    def stop(self) -> None:
        self._running = False
        if self._task:
            self._task.cancel()
        logger.info("Rollback watchdog stopped")

    async def _watch_loop(self) -> None:
        while self._running:
            try:
                await self._check_deployments()
            except Exception as e:
                logger.error(f"Watchdog check failed: {e}")
            await asyncio.sleep(60)  # Check every minute

    async def _check_deployments(self) -> None:
        async with httpx.AsyncClient(timeout=10.0) as client:
            # Fetch all active websites
            try:
                resp = await client.get(f"{settings.api_gateway_url}/internal/canary/active")
                if resp.status_code != 200:
                    return
                data = resp.json()
                deployments: list[dict[str, Any]] = data.get("deployments", [])
            except Exception:
                return

            for deployment in deployments:
                await self._check_deployment(client, deployment)

    async def _check_deployment(
        self,
        client: httpx.AsyncClient,
        deployment: dict[str, Any],
    ) -> None:
        deployment_id = deployment.get("id")
        website_id = deployment.get("websiteId")
        baseline = deployment.get("kpiBaseline", {})

        if not deployment_id or not baseline:
            return

        # Fetch current KPIs from API gateway
        try:
            resp = await client.get(
                f"{settings.api_gateway_url}/api/v1/websites/{website_id}/health",
            )
            if resp.status_code != 200:
                return
            health_data = resp.json()
            current_kpis = self._extract_kpis(health_data)
        except Exception as e:
            logger.error(f"Failed to fetch KPIs for {website_id}: {e}")
            return

        # Check for degradation
        degradation = self._detect_degradation(baseline, current_kpis)
        if degradation:
            logger.warning(
                f"KPI degradation detected for deployment {deployment_id}: "
                f"{degradation['metric']} changed by {degradation['change']:.1%}"
            )
            await self._trigger_rollback(client, deployment_id, degradation)
        else:
            # KPIs are healthy — try to advance the canary
            await self._try_advance(client, deployment_id, current_kpis)

    def _extract_kpis(self, health_data: dict[str, Any]) -> dict[str, float]:
        """Extract KPI values from website health response."""
        categories = health_data.get("categories", {})
        return {
            "ux_score": float(categories.get("ux", 80)),
            "performance_score": float(categories.get("performance", 80)),
            "seo_score": float(categories.get("seo", 80)),
            "conversion_rate": float(categories.get("conversion", 80)) / 100,
        }

    def _detect_degradation(
        self,
        baseline: dict[str, float],
        current: dict[str, float],
    ) -> dict[str, Any] | None:
        for metric, base_value in baseline.items():
            cur_value = current.get(metric)
            if cur_value is None or base_value == 0:
                continue

            change = (cur_value - base_value) / base_value
            threshold = DEGRADATION_THRESHOLDS.get(metric, 0.10)
            is_worse = metric in WORSE_METRICS

            degraded = (is_worse and change > threshold) or (not is_worse and change < -threshold)

            if degraded:
                return {"metric": metric, "change": change, "threshold": threshold}

        return None

    async def _trigger_rollback(
        self,
        client: httpx.AsyncClient,
        deployment_id: str,
        degradation: dict[str, Any],
    ) -> None:
        try:
            await client.post(
                f"{settings.api_gateway_url}/api/v1/canary/{deployment_id}/rollback",
                json={
                    "reason": f"Auto-rollback: {degradation['metric']} degraded by "
                              f"{abs(degradation['change']):.1%} (threshold: {degradation['threshold']:.0%})"
                },
            )
            logger.info(f"Auto-rollback triggered for deployment {deployment_id}")
        except Exception as e:
            logger.error(f"Failed to trigger rollback for {deployment_id}: {e}")

    async def _try_advance(
        self,
        client: httpx.AsyncClient,
        deployment_id: str,
        current_kpis: dict[str, float],
    ) -> None:
        """Advance canary to next traffic stage if KPIs are healthy."""
        try:
            await client.post(
                f"{settings.api_gateway_url}/api/v1/canary/{deployment_id}/advance",
                json={"kpiCurrent": current_kpis},
            )
        except Exception:
            pass  # Not critical if advance fails


watchdog = RollbackWatchdog()
