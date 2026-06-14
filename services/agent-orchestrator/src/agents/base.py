from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any
import logging

logger = logging.getLogger(__name__)


@dataclass
class AgentContext:
    website_id: str
    org_id: str
    mode: str  # observer | assisted | autonomous
    behavioral_data: dict[str, Any] = field(default_factory=dict)
    performance_data: dict[str, Any] = field(default_factory=dict)
    seo_data: dict[str, Any] = field(default_factory=dict)


@dataclass
class AgentInsight:
    agent: str
    category: str
    title: str
    description: str
    impact_score: float  # 0.0 – 1.0
    confidence: float    # 0.0 – 1.0
    can_auto_fix: bool
    code_patch: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


class BaseAgent(ABC):
    """Base class for all NexaMind agents."""

    name: str
    category: str

    def __init__(self, client: Any) -> None:
        self.client = client
        self.logger = logging.getLogger(f"nexamind.{self.__class__.__name__}")

    @abstractmethod
    async def analyze(self, ctx: AgentContext) -> list[AgentInsight]:
        """Analyze website context and return insights."""
        ...

    def _build_system_prompt(self) -> str:
        return f"""You are the NexaMind {self.name}, an expert AI agent specializing in {self.category}.

Your role is to analyze website data and generate highly specific, actionable insights.

IMPORTANT RULES:
- Never say generic things like "users left the page". Always explain WHY.
- Insights must include impact scores (0.0-1.0) reflecting revenue/conversion potential.
- Confidence must reflect data quality. Low data = low confidence.
- Only mark can_auto_fix=true if the fix is safe to apply without human review.
- Be specific: include element names, URLs, percentages, time durations.
- Think like a senior expert with 10+ years experience in your domain.
"""
