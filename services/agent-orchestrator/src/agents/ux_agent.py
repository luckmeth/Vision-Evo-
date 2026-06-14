import json
from .base import AgentContext, AgentInsight, BaseAgent


class UXAgent(BaseAgent):
    name = "UX Intelligence Agent"
    category = "UX/UI optimization and conversion rate improvement"

    async def analyze(self, ctx: AgentContext) -> list[AgentInsight]:
        data = ctx.behavioral_data
        if not data:
            return []

        prompt = f"""Analyze this behavioral data for website {ctx.website_id} and identify UX issues.

BEHAVIORAL DATA:
{json.dumps(data, indent=2)}

Generate 2-4 specific, high-value UX insights. For each insight provide:
1. A specific, non-generic title
2. A detailed description explaining the ROOT CAUSE (not just the symptom)
3. impact_score: 0.0-1.0 based on potential conversion/revenue impact
4. confidence: 0.0-1.0 based on data quality and sample size
5. can_auto_fix: true only if safe CSS/copy change
6. code_patch: if can_auto_fix, provide the specific fix

Return a JSON array of insight objects. Schema:
{{
  "insights": [
    {{
      "title": "string",
      "description": "string",
      "impact_score": 0.0-1.0,
      "confidence": 0.0-1.0,
      "can_auto_fix": boolean,
      "code_patch": "string or null",
      "metadata": {{}}
    }}
  ]
}}"""

        # Works with any provider (Anthropic, Gemini, Groq, OpenRouter)
        response = await self.client.complete(
            system=self._build_system_prompt(),
            user=prompt,
        )

        try:
            content = response.text
            start = content.find("{")
            end = content.rfind("}") + 1
            parsed = json.loads(content[start:end])

            return [
                AgentInsight(
                    agent=self.name,
                    category="ux",
                    title=i["title"],
                    description=i["description"],
                    impact_score=float(i["impact_score"]),
                    confidence=float(i["confidence"]),
                    can_auto_fix=bool(i["can_auto_fix"]),
                    code_patch=i.get("code_patch"),
                    metadata=i.get("metadata", {}),
                )
                for i in parsed.get("insights", [])
            ]
        except (json.JSONDecodeError, KeyError, IndexError) as e:
            self.logger.error(f"Failed to parse UX agent response: {e}")
            return []
