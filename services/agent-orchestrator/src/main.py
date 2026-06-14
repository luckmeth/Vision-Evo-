import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator, Any

from fastapi import FastAPI, HTTPException, BackgroundTasks
from pydantic import BaseModel

from .config import settings
from .orchestrator import AgentOrchestrator
from .agents.developer_agent import DeveloperAgent
from .sandbox import sandbox
from .watchdog import watchdog
from .git_integration import GitHubIntegration, make_pr_body
from .prediction import forecast_all
import anthropic

logging.basicConfig(level=settings.log_level)
logger = logging.getLogger("nexamind.agent-service")

orchestrator: AgentOrchestrator | None = None


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    global orchestrator
    orchestrator = AgentOrchestrator()
    watchdog.start()
    logger.info("NexaMind Agent Orchestrator started")
    yield
    watchdog.stop()
    logger.info("NexaMind Agent Orchestrator shutting down")


app = FastAPI(
    title="NexaMind Agent Orchestrator",
    version="0.2.0",
    lifespan=lifespan,
)


# ── Health ────────────────────────────────────────────────────────────────────

@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "nexamind-agent-orchestrator", "version": "0.2.0"}


# ── Analysis ──────────────────────────────────────────────────────────────────

class AnalyzeRequest(BaseModel):
    website_id: str
    org_id: str
    mode: str = "observer"
    behavioral_data: dict[str, Any] | None = None
    performance_data: dict[str, Any] | None = None
    seo_data: dict[str, Any] | None = None


class AnalyzeResponse(BaseModel):
    ok: bool
    insights_count: int
    insights: list[dict[str, Any]]


@app.post("/analyze", response_model=AnalyzeResponse)
async def analyze(request: AnalyzeRequest) -> AnalyzeResponse:
    if orchestrator is None:
        raise HTTPException(status_code=503, detail="Orchestrator not initialized")

    insights = await orchestrator.analyze_website(
        website_id=request.website_id,
        org_id=request.org_id,
        mode=request.mode,
        behavioral_data=request.behavioral_data,
        performance_data=request.performance_data,
        seo_data=request.seo_data,
    )
    return AnalyzeResponse(ok=True, insights_count=len(insights), insights=insights)


@app.post("/analyze/async")
async def analyze_async(request: AnalyzeRequest, background_tasks: BackgroundTasks) -> dict[str, Any]:
    """Fire-and-forget analysis — results persisted to DB asynchronously."""
    if orchestrator is None:
        raise HTTPException(status_code=503, detail="Orchestrator not initialized")

    async def run() -> None:
        await orchestrator.analyze_website(  # type: ignore[union-attr]
            website_id=request.website_id,
            org_id=request.org_id,
            mode=request.mode,
            behavioral_data=request.behavioral_data,
            performance_data=request.performance_data,
            seo_data=request.seo_data,
        )

    background_tasks.add_task(run)
    return {"ok": True, "message": "Analysis queued", "website_id": request.website_id}


# ── Developer Agent ───────────────────────────────────────────────────────────

class PatchRequest(BaseModel):
    insight_id: str
    insight_title: str
    insight_description: str
    category: str
    existing_code: str | None = None
    framework: str = "react"


class PatchResponse(BaseModel):
    ok: bool
    patch: dict[str, Any]
    sandbox: dict[str, Any] | None = None


@app.post("/patch", response_model=PatchResponse)
async def generate_patch(request: PatchRequest) -> PatchResponse:
    """Generate, sandbox-validate, and optionally open a PR for a code patch."""
    client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
    agent = DeveloperAgent(client)

    patch = await agent.generate_patch(
        insight_title=request.insight_title,
        insight_description=request.insight_description,
        category=request.category,
        existing_code=request.existing_code,
        framework=request.framework,
    )

    sandbox_result = None
    if patch.get("patch"):
        sandbox_result = (await sandbox.validate(
            patch_code=patch["patch"],
            file_path=patch.get("file_path", "unknown"),
            language=request.framework,
        )).to_dict()
        patch["sandbox_passed"] = sandbox_result["passed"]

    return PatchResponse(ok=True, patch=patch, sandbox=sandbox_result)


# ── GitHub PR ────────────────────────────────────────────────────────────────

class CreatePRRequest(BaseModel):
    github_token: str
    owner: str
    repo: str
    file_path: str
    new_content: str
    pr_title: str
    insight_title: str
    insight_description: str
    estimated_impact: str
    agent_name: str = "Developer Intelligence Agent"
    base_branch: str = "main"


@app.post("/create-pr")
async def create_pr(request: CreatePRRequest) -> dict[str, Any]:
    """Create a GitHub branch + PR for an AI-generated patch."""
    git = GitHubIntegration(request.github_token, request.owner, request.repo)

    pr_body = make_pr_body(
        insight_title=request.insight_title,
        insight_description=request.insight_description,
        estimated_impact=request.estimated_impact,
        agent_name=request.agent_name,
    )

    result = await git.create_patch_pr(
        file_path=request.file_path,
        new_content=request.new_content,
        pr_title=request.pr_title,
        pr_body=pr_body,
        base_branch=request.base_branch,
    )

    return {"ok": True, **result}


# ── Sandbox ──────────────────────────────────────────────────────────────────

class SandboxRequest(BaseModel):
    code: str
    file_path: str
    language: str = "typescript"


@app.post("/sandbox/validate")
async def validate_sandbox(request: SandboxRequest) -> dict[str, Any]:
    """Run safety checks on a code patch."""
    result = await sandbox.validate(
        patch_code=request.code,
        file_path=request.file_path,
        language=request.language,
    )
    return {"ok": result.passed, "result": result.to_dict()}


# ── Prediction Service ────────────────────────────────────────────────────────

class ForecastRequest(BaseModel):
    website_id: str
    metrics_history: dict[str, list[float]]  # metric_name → [daily_values, oldest→newest]


@app.post("/forecast")
async def forecast(request: ForecastRequest) -> dict[str, Any]:
    """Forecast KPI trends and detect projected decline."""
    forecasts = forecast_all(request.metrics_history)
    alerts = [f for f in forecasts if f["alert"]]
    return {
        "ok": True,
        "website_id": request.website_id,
        "forecasts": forecasts,
        "alerts": alerts,
        "alert_count": len(alerts),
    }


# ── Feedback Loop ─────────────────────────────────────────────────────────────

class FeedbackRequest(BaseModel):
    insight_id: str
    website_id: str
    agent: str
    category: str
    outcome: str  # 'accepted' | 'rejected' | 'auto_applied' | 'rolled_back'
    impact_observed: float | None = None  # actual measured impact after deployment


@app.post("/feedback")
async def record_feedback(request: FeedbackRequest) -> dict[str, Any]:
    """
    Record the outcome of an insight recommendation for reinforcement learning.
    Stores patterns in agent memory so future insights improve.
    """
    if orchestrator is None:
        return {"ok": False, "error": "Orchestrator not initialized"}

    # Build a memory entry summarizing what happened
    memory_content = (
        f"Insight category={request.category} outcome={request.outcome}. "
        f"Impact observed: {request.impact_observed or 'not measured'}. "
        f"Agent: {request.agent}. Website: {request.website_id}"
    )

    # Persist to agent memory for future recall
    await orchestrator.memory.store(
        agent=request.agent,
        website_id=request.website_id,
        memory_type=f"feedback_{request.outcome}",
        content=memory_content,
    )

    logger.info(f"Feedback recorded: insight={request.insight_id} outcome={request.outcome}")
    return {"ok": True, "memory_stored": True}
