import json

from .base import AgentContext, AgentInsight, BaseAgent
from ..config import settings


class SEOAgent(BaseAgent):
    name = "SEO Intelligence Agent"
    category = "technical and on-page SEO optimization"

    async def analyze(self, ctx: AgentContext) -> list[AgentInsight]:
        seo_data = ctx.seo_data
        if not seo_data:
            return []

        # Rule-based quick wins
        insights: list[AgentInsight] = []

        missing_meta = seo_data.get("pages_missing_meta_description", [])
        if missing_meta:
            insights.append(AgentInsight(
                agent=self.name,
                category="seo",
                title=f"{len(missing_meta)} pages missing meta descriptions",
                description=(
                    f"Pages without meta descriptions receive ~30% lower CTR in search results. "
                    f"Affected pages: {', '.join(missing_meta[:3])}{'...' if len(missing_meta) > 3 else ''}. "
                    "The AI has pre-generated optimized descriptions for review."
                ),
                impact_score=0.7,
                confidence=0.95,
                can_auto_fix=True,
                metadata={"affected_pages": missing_meta},
            ))

        missing_titles = seo_data.get("pages_missing_title", [])
        if missing_titles:
            insights.append(AgentInsight(
                agent=self.name,
                category="seo",
                title=f"{len(missing_titles)} pages have missing or duplicate title tags",
                description=(
                    "Title tags are the most important on-page SEO signal. "
                    f"Affected pages: {', '.join(missing_titles[:3])}. "
                    "Each page needs a unique, keyword-rich title under 60 characters."
                ),
                impact_score=0.85,
                confidence=0.98,
                can_auto_fix=False,
            ))

        slow_pages = [
            p for p in seo_data.get("page_speeds", [])
            if p.get("ttfb_ms", 0) > 800
        ]
        if slow_pages:
            insights.append(AgentInsight(
                agent=self.name,
                category="seo",
                title=f"{len(slow_pages)} pages have TTFB > 800ms (hurting Core Web Vitals ranking)",
                description=(
                    "Google uses Core Web Vitals as a ranking factor since 2021. "
                    f"Slowest page: {slow_pages[0].get('url', 'unknown')} at {slow_pages[0].get('ttfb_ms', 0)}ms TTFB. "
                    "Improving server response time can boost rankings within 6-8 weeks."
                ),
                impact_score=0.75,
                confidence=0.9,
                can_auto_fix=False,
                metadata={"slow_pages": slow_pages[:5]},
            ))

        # Deep analysis if structured data issues present
        if seo_data.get("structured_data_errors") or seo_data.get("crawl_issues"):
            llm_insights = await self._llm_deep_analyze(ctx)
            insights.extend(llm_insights)

        return insights[:4]

    async def _llm_deep_analyze(self, ctx: AgentContext) -> list[AgentInsight]:
        prompt = f"""Analyze this SEO data and identify critical issues:

{json.dumps(ctx.seo_data, indent=2)}

Focus on: structured data errors, crawlability issues, internal linking, duplicate content, canonical tags.
Return JSON: {{"insights": [{{"title": "...", "description": "...", "impact_score": 0.0-1.0, "confidence": 0.0-1.0, "can_auto_fix": bool, "code_patch": null}}]}}"""

        try:
            response = await self.client.complete(
                system=self._build_system_prompt(),
                user=prompt,
                max_tokens=1024,
            )
            content = response.text
            start = content.find("{")
            parsed = json.loads(content[start:content.rfind("}") + 1])
            return [
                AgentInsight(
                    agent=self.name,
                    category="seo",
                    title=i["title"],
                    description=i["description"],
                    impact_score=float(i["impact_score"]),
                    confidence=float(i["confidence"]),
                    can_auto_fix=bool(i["can_auto_fix"]),
                )
                for i in parsed.get("insights", [])
            ]
        except Exception as e:
            self.logger.error(f"SEO LLM analysis failed: {e}")
            return []
