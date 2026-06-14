import json

from .base import AgentContext, AgentInsight, BaseAgent
from ..config import settings


# Core Web Vitals thresholds
CWV_THRESHOLDS = {
    "lcp": {"good": 2500, "poor": 4000},
    "fid": {"good": 100, "poor": 300},
    "cls": {"good": 0.1, "poor": 0.25},
    "fcp": {"good": 1800, "poor": 3000},
    "ttfb": {"good": 800, "poor": 1800},
}


def _cwv_score(metric: str, value: float) -> float:
    thresholds = CWV_THRESHOLDS.get(metric, {"good": 0, "poor": 0})
    if value <= thresholds["good"]:
        return 0.1
    if value >= thresholds["poor"]:
        return 0.9
    range_size = thresholds["poor"] - thresholds["good"]
    return 0.1 + 0.8 * (value - thresholds["good"]) / range_size


class PerformanceAgent(BaseAgent):
    name = "Performance Intelligence Agent"
    category = "web performance optimization and Core Web Vitals"

    async def analyze(self, ctx: AgentContext) -> list[AgentInsight]:
        perf_data = ctx.performance_data
        if not perf_data:
            return []

        # Quick rule-based insights for clear threshold violations
        insights: list[AgentInsight] = []
        cwv = perf_data.get("core_web_vitals", {})

        for metric, value in cwv.items():
            threshold = CWV_THRESHOLDS.get(metric.lower())
            if not threshold or value is None:
                continue

            if float(value) > threshold["good"]:
                impact = _cwv_score(metric.lower(), float(value))
                insights.append(
                    AgentInsight(
                        agent=self.name,
                        category="performance",
                        title=f"{metric.upper()} is {value}ms — above {threshold['good']}ms threshold",
                        description=self._describe_cwv_issue(metric, float(value), perf_data),
                        impact_score=round(impact, 2),
                        confidence=0.95,
                        can_auto_fix=metric.lower() in ("lcp", "fcp"),
                        metadata={"metric": metric, "value": value, "threshold": threshold["good"]},
                    )
                )

        # Use LLM for deeper analysis if we have richer data
        if perf_data.get("resources"):
            llm_insights = await self._llm_analyze(ctx)
            insights.extend(llm_insights)

        return insights[:4]

    def _describe_cwv_issue(self, metric: str, value: float, data: dict) -> str:
        descriptions = {
            "lcp": (
                f"Largest Contentful Paint is {value:.0f}ms. "
                "The largest visible element (likely a hero image or heading) is loading too slowly. "
                "Check for render-blocking resources, unoptimized images, and slow server response times."
            ),
            "fid": (
                f"First Input Delay is {value:.0f}ms. "
                "The main thread is busy parsing large JavaScript bundles when users first interact. "
                "Consider code splitting, deferring non-critical scripts, and reducing third-party impact."
            ),
            "cls": (
                f"Cumulative Layout Shift is {value:.3f}. "
                "Elements are shifting position after initial paint, causing visual instability. "
                "Common causes: images without dimensions, ads, and dynamically injected content."
            ),
        }
        return descriptions.get(metric.lower(), f"{metric} is {value} — exceeds the 'good' threshold.")

    async def _llm_analyze(self, ctx: AgentContext) -> list[AgentInsight]:
        prompt = f"""Analyze this performance data and identify optimization opportunities:

{json.dumps(ctx.performance_data, indent=2)}

Focus on: bundle size, resource loading, caching, compression, third-party scripts.
Return a JSON array with 1-2 specific insights using the schema:
{{"insights": [{{"title": "...", "description": "...", "impact_score": 0.0-1.0, "confidence": 0.0-1.0, "can_auto_fix": bool, "code_patch": null}}]}}"""

        try:
            response = await self.client.complete(
                system=self._build_system_prompt(),
                user=prompt,
                max_tokens=1024,
            )
            content = response.text
            start = content.find("{")
            end = content.rfind("}") + 1
            parsed = json.loads(content[start:end])
            return [
                AgentInsight(
                    agent=self.name,
                    category="performance",
                    title=i["title"],
                    description=i["description"],
                    impact_score=float(i["impact_score"]),
                    confidence=float(i["confidence"]),
                    can_auto_fix=bool(i["can_auto_fix"]),
                )
                for i in parsed.get("insights", [])
            ]
        except Exception as e:
            self.logger.error(f"Performance LLM analysis failed: {e}")
            return []
