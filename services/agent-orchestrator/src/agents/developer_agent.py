"""
Developer Agent — generates production-ready code patches from insights.

Given an insight with can_auto_fix=True, this agent:
1. Understands the root cause and affected code area
2. Generates a minimal, safe code patch
3. Writes accompanying tests
4. Creates a PR description
"""

import json

from .base import AgentContext, AgentInsight, BaseAgent
from ..config import settings


class DeveloperAgent(BaseAgent):
    name = "Developer Intelligence Agent"
    category = "code generation and automated fix implementation"

    async def analyze(self, ctx: AgentContext) -> list[AgentInsight]:
        # Developer agent is triggered on-demand, not during bulk analysis
        return []

    async def generate_patch(
        self,
        insight_title: str,
        insight_description: str,
        category: str,
        existing_code: str | None = None,
        framework: str = "react",
    ) -> dict:
        """Generate a code patch for a specific insight."""
        context = f"Framework: {framework}\n"
        if existing_code:
            context += f"\nExisting code:\n```\n{existing_code}\n```\n"

        prompt = f"""You are a senior {framework} developer. Generate a minimal, production-ready code patch.

INSIGHT: {insight_title}
ROOT CAUSE: {insight_description}
CATEGORY: {category}
{context}

Generate a patch that:
1. Fixes the exact issue described
2. Is minimal — touch only what's necessary
3. Follows best practices for {framework}
4. Includes a brief explanation

Return JSON:
{{
  "patch": "the complete fixed code",
  "file_path": "relative path to the file to change",
  "description": "1-2 sentence explanation of the change",
  "pr_title": "concise PR title",
  "pr_body": "PR description with before/after",
  "estimated_impact": "what metric this should improve and by how much",
  "safe_to_auto_apply": boolean
}}"""

        try:
            response = self.client.messages.create(
                model=settings.orchestrator_model,
                max_tokens=2048,
                system=self._build_system_prompt(),
                messages=[{"role": "user", "content": prompt}],
            )
            content = response.content[0].text
            start = content.find("{")
            end = content.rfind("}") + 1
            return json.loads(content[start:end])
        except Exception as e:
            self.logger.error(f"Developer agent patch generation failed: {e}")
            return {
                "patch": None,
                "error": str(e),
                "safe_to_auto_apply": False,
            }

    async def write_tests(self, patch: str, framework: str = "react") -> str:
        """Generate unit/integration tests for a generated patch."""
        prompt = f"""Write tests for this code change.

PATCHED CODE:
```
{patch}
```

Framework: {framework}
Testing library: {('Jest + React Testing Library' if framework == 'react' else 'pytest')}

Return only the test code, no explanation."""

        try:
            response = self.client.messages.create(
                model=settings.triage_model,
                max_tokens=1024,
                system=self._build_system_prompt(),
                messages=[{"role": "user", "content": prompt}],
            )
            return response.content[0].text
        except Exception as e:
            self.logger.error(f"Test generation failed: {e}")
            return ""
