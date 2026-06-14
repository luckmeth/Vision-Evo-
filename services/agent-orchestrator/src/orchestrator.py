"""
NexaMind Agent Orchestrator

Coordinates all agents, manages execution order, deduplicates insights,
and persists results to the database.
"""

import logging
import httpx
from typing import Any

from .llm_client import create_llm_client
from .agents.base import AgentContext, AgentInsight
from .agents.ux_agent import UXAgent
from .agents.performance_agent import PerformanceAgent
from .agents.seo_agent import SEOAgent
from .memory import AgentMemory

logger = logging.getLogger("nexamind.orchestrator")


class AgentOrchestrator:
    def __init__(self) -> None:
        self.client = create_llm_client()
        self.memory = AgentMemory(self.client)
        self.agents = [
            UXAgent(self.client),
            PerformanceAgent(self.client),
            SEOAgent(self.client),
        ]

    async def analyze_website(
        self,
        website_id: str,
        org_id: str,
        mode: str,
        behavioral_data: dict[str, Any] | None = None,
        performance_data: dict[str, Any] | None = None,
        seo_data: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        ctx = AgentContext(
            website_id=website_id,
            org_id=org_id,
            mode=mode,
            behavioral_data=behavioral_data or {},
            performance_data=performance_data or {},
            seo_data=seo_data or {},
        )

        logger.info(f"Starting analysis for website {website_id} in {mode} mode")

        # Run agents concurrently
        import asyncio
        results = await asyncio.gather(
            *[agent.analyze(ctx) for agent in self.agents],
            return_exceptions=True,
        )

        all_insights: list[AgentInsight] = []
        for i, result in enumerate(results):
            if isinstance(result, Exception):
                logger.error(f"Agent {self.agents[i].name} failed: {result}")
                continue
            all_insights.extend(result)

        # Sort by impact score descending
        all_insights.sort(key=lambda x: x.impact_score, reverse=True)

        # Persist insights to API gateway
        serialized = [
            {
                "websiteId": website_id,
                "agent": insight.agent,
                "category": insight.category,
                "title": insight.title,
                "description": insight.description,
                "impactScore": insight.impact_score,
                "confidence": insight.confidence,
                "canAutoFix": insight.can_auto_fix,
                "codePatch": insight.code_patch,
                "metadata": insight.metadata,
            }
            for insight in all_insights
        ]

        await self._persist_insights(serialized)
        logger.info(f"Generated {len(serialized)} insights for website {website_id}")

        return serialized

    async def _persist_insights(self, insights: list[dict[str, Any]]) -> None:
        if not insights:
            return
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                await client.post(
                    f"{settings.api_gateway_url}/internal/insights/bulk",
                    json={"insights": insights},
                )
        except Exception as e:
            logger.error(f"Failed to persist insights: {e}")
