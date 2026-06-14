"""
NexaMind live-site test harness.

Fetches a real public URL, extracts real SEO + performance signals, and runs
them through NexaMind's actual SEO + Performance agents (rule-based path — no
LLM key required). Proves the intelligence layer works against a live site.

Usage:
    python tooling/scripts/test_live_site.py https://www.moshimoshinippon.com
"""

from __future__ import annotations

import asyncio
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

# Windows consoles default to cp1252 and choke on box-drawing chars.
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

import httpx
from bs4 import BeautifulSoup

# Make the orchestrator package importable
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "services" / "agent-orchestrator"))

from src.agents.base import AgentContext  # noqa: E402
from src.agents.seo_agent import SEOAgent  # noqa: E402
from src.agents.performance_agent import PerformanceAgent  # noqa: E402


def fetch(url: str) -> tuple[str, float, int, int]:
    """Return (html, ttfb_ms, total_ms, num_bytes)."""
    headers = {
        "User-Agent": "Mozilla/5.0 (NexaMind-LiveTest/1.0) AppleWebKit/537.36",
        "Accept": "text/html,application/xhtml+xml",
    }
    with httpx.Client(timeout=30, follow_redirects=True, headers=headers) as client:
        start = time.perf_counter()
        with client.stream("GET", url) as resp:
            resp.raise_for_status()
            ttfb_ms = (time.perf_counter() - start) * 1000
            body = resp.read()
        total_ms = (time.perf_counter() - start) * 1000
    return body.decode("utf-8", errors="replace"), ttfb_ms, total_ms, len(body)


def extract_signals(url: str, html: str, ttfb_ms: float, total_ms: float, num_bytes: int) -> dict:
    soup = BeautifulSoup(html, "html.parser")

    title = soup.title.string.strip() if soup.title and soup.title.string else None
    meta_desc_tag = soup.find("meta", attrs={"name": "description"})
    meta_desc = meta_desc_tag.get("content", "").strip() if meta_desc_tag else None
    canonical = soup.find("link", attrs={"rel": "canonical"})
    h1s = soup.find_all("h1")
    imgs = soup.find_all("img")
    imgs_no_alt = [i for i in imgs if not (i.get("alt") or "").strip()]
    scripts = soup.find_all("script")
    ext_scripts = [s for s in scripts if s.get("src")]
    has_viewport = bool(soup.find("meta", attrs={"name": "viewport"}))
    has_jsonld = bool(soup.find("script", attrs={"type": "application/ld+json"}))
    has_og = bool(soup.find("meta", attrs={"property": "og:title"}))

    return {
        "url": url,
        "title": title,
        "title_len": len(title) if title else 0,
        "meta_desc": meta_desc,
        "meta_desc_len": len(meta_desc) if meta_desc else 0,
        "canonical": bool(canonical),
        "h1_count": len(h1s),
        "img_count": len(imgs),
        "img_missing_alt": len(imgs_no_alt),
        "script_count": len(scripts),
        "ext_script_count": len(ext_scripts),
        "has_viewport": has_viewport,
        "has_jsonld": has_jsonld,
        "has_og": has_og,
        "ttfb_ms": round(ttfb_ms),
        "total_ms": round(total_ms),
        "kb": round(num_bytes / 1024, 1),
    }


def build_seo_data(s: dict) -> dict:
    """Map real signals into the schema SEOAgent.analyze() consumes."""
    return {
        "pages_missing_meta_description": [s["url"]] if not s["meta_desc"] else [],
        "pages_missing_title": [s["url"]] if not s["title"] else [],
        "page_speeds": [{"url": s["url"], "ttfb_ms": s["ttfb_ms"]}],
        # Left empty on purpose so the rule-based path runs without an LLM key:
        "structured_data_errors": [],
        "crawl_issues": [],
    }


def build_performance_data(s: dict) -> dict:
    """Real TTFB measurement + a transparent FCP estimate. No 'resources' key
    so the LLM deep-analysis path stays disabled (no API key needed)."""
    fcp_estimate = s["ttfb_ms"] + min(s["total_ms"] - s["ttfb_ms"], 3000)
    return {
        "core_web_vitals": {
            "ttfb": s["ttfb_ms"],
            "fcp": round(fcp_estimate),
        }
    }


def hr(char: str = "─") -> str:
    return char * 64


async def main() -> None:
    url = sys.argv[1] if len(sys.argv) > 1 else "https://www.moshimoshinippon.com"
    if not urlparse(url).scheme:
        url = "https://" + url

    print(hr("="))
    print(f"  NexaMind Live-Site Test  →  {url}")
    print(hr("="))

    try:
        html, ttfb, total, nbytes = fetch(url)
    except Exception as e:
        print(f"\n[FAIL] Could not fetch site: {e}")
        sys.exit(1)

    s = extract_signals(url, html, ttfb, total, nbytes)

    print("\n[1] RAW SIGNALS EXTRACTED FROM LIVE PAGE")
    print(hr())
    print(f"  Title              : {s['title']!r} ({s['title_len']} chars)")
    print(f"  Meta description   : {('present, %d chars' % s['meta_desc_len']) if s['meta_desc'] else 'MISSING'}")
    print(f"  Canonical tag      : {'yes' if s['canonical'] else 'no'}")
    print(f"  <h1> count         : {s['h1_count']}")
    print(f"  Images             : {s['img_count']} ({s['img_missing_alt']} missing alt)")
    print(f"  <script> tags      : {s['script_count']} ({s['ext_script_count']} external)")
    print(f"  Mobile viewport    : {'yes' if s['has_viewport'] else 'no'}")
    print(f"  JSON-LD structured : {'yes' if s['has_jsonld'] else 'no'}")
    print(f"  OpenGraph tags     : {'yes' if s['has_og'] else 'no'}")
    print(f"  TTFB (measured)    : {s['ttfb_ms']} ms")
    print(f"  Full load          : {s['total_ms']} ms")
    print(f"  HTML size          : {s['kb']} KB")

    seo_data = build_seo_data(s)
    perf_data = build_performance_data(s)
    ctx = AgentContext(
        website_id=urlparse(url).netloc,
        org_id="live-test",
        mode="observer",
        seo_data=seo_data,
        performance_data=perf_data,
    )

    # client=None is safe: the rule-based path never calls the LLM.
    seo_agent = SEOAgent(client=None)
    perf_agent = PerformanceAgent(client=None)

    seo_insights = await seo_agent.analyze(ctx)
    perf_insights = await perf_agent.analyze(ctx)

    print("\n[2] NEXAMIND AGENT INSIGHTS (rule-based, no LLM key)")
    print(hr())
    all_insights = sorted(
        seo_insights + perf_insights, key=lambda i: i.impact_score, reverse=True
    )
    if not all_insights:
        print("  No threshold violations detected — the page looks healthy on the")
        print("  signals NexaMind can measure server-side.")
    for i in all_insights:
        print(f"\n  ● [{i.category.upper()}] {i.title}")
        print(f"    impact={i.impact_score}  confidence={i.confidence}  auto_fix={i.can_auto_fix}")
        print(f"    {i.description}")

    print("\n" + hr("="))
    print("  RESULT: harness ran end-to-end against the live site.")
    print(f"  Agents executed: SEO + Performance. Insights generated: {len(all_insights)}.")
    print("  (UX agent + LLM deep-analysis need an API key — see note below.)")
    print(hr("="))


if __name__ == "__main__":
    asyncio.run(main())
