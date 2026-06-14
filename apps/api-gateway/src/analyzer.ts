/**
 * Real website analyzer.
 *
 * Fetches a live URL, measures real TTFB, parses the actual HTML, and produces
 * genuine SEO / performance / accessibility insights with copy-pasteable fixes.
 */

export interface AnalyzedInsight {
  agent: string
  category: string
  title: string
  description: string
  impactScore: number
  confidence: number
  canAutoFix: boolean
  codePatch?: string
}

export interface AnalysisResult {
  url: string
  ttfbMs: number
  totalMs: number
  htmlKb: number
  insights: AnalyzedInsight[]
  signals: Record<string, unknown>
}

function match(html: string, re: RegExp): string | null {
  const m = html.match(re)
  return m ? (m[1] ?? '').trim() : null
}

function countMatches(html: string, re: RegExp): number {
  return (html.match(re) ?? []).length
}

export async function analyzeWebsite(rawUrl: string): Promise<AnalysisResult> {
  const url = /^https?:\/\//.test(rawUrl) ? rawUrl : `https://${rawUrl}`

  const start = Date.now()
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (NexaMind-Analyzer/1.0)' },
    redirect: 'follow',
  })
  const ttfbMs = Date.now() - start
  const html = await res.text()
  const totalMs = Date.now() - start
  const htmlKb = Math.round((html.length / 1024) * 10) / 10

  // ── Extract real signals from the actual HTML ───────────────────────────────
  const title = match(html, /<title[^>]*>([^<]*)<\/title>/i)
  const metaDesc = match(html, /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)
    ?? match(html, /<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i)
  const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(html)
  const hasCanonical = /<link[^>]+rel=["']canonical["']/i.test(html)
  const ogImage = match(html, /<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']*)["']/i)
  const ogTitle = /<meta[^>]+property=["']og:title["']/i.test(html)
  const hasJsonLd = /<script[^>]+type=["']application\/ld\+json["']/i.test(html)
  const h1Count = countMatches(html, /<h1[\s>]/gi)
  const imgCount = countMatches(html, /<img[\s>]/gi)
  const imgWithAlt = countMatches(html, /<img[^>]+alt=["'][^"']/gi)
  const imgMissingAlt = Math.max(0, imgCount - imgWithAlt)
  const scriptCount = countMatches(html, /<script[\s>]/gi)
  const isSpaShell = /<div id=["']root["']>\s*<\/div>/i.test(html) || (imgCount === 0 && h1Count === 0 && html.length < 4000)

  // Derive a clean display name and canonical URL from the target
  const displayName = title ?? new URL(url).hostname
  const canonicalUrl = url

  const signals = {
    title, titleLen: title?.length ?? 0, metaDesc, metaDescLen: metaDesc?.length ?? 0,
    hasViewport, hasCanonical, ogImage, ogTitle, hasJsonLd, h1Count, imgCount,
    imgMissingAlt, scriptCount, isSpaShell, ttfbMs, htmlKb,
  }

  const insights: AnalyzedInsight[] = []

  // ── SEO: missing meta description ───────────────────────────────────────────
  if (!metaDesc) {
    insights.push({
      agent: 'SEO Intelligence Agent', category: 'seo',
      title: 'Missing meta description on the homepage',
      description: `The page <${displayName}> has no <meta name="description">. Search engines fall back to scraping random page text, which lowers click-through from search results by an estimated 20-30%. Add a 145-155 character description with your core value proposition.`,
      impactScore: 0.72, confidence: 0.98, canAutoFix: true,
      codePatch: `<!-- Add inside <head> -->\n<meta name="description" content="Describe what ${displayName} does in 145-155 characters with a clear call to action." />`,
    })
  } else if (metaDesc.length < 70 || metaDesc.length > 165) {
    insights.push({
      agent: 'SEO Intelligence Agent', category: 'seo',
      title: `Meta description length is ${metaDesc.length} chars (optimal is 145-155)`,
      description: `Your meta description is ${metaDesc.length < 70 ? 'too short — it wastes SERP real estate' : 'too long — Google truncates it'}. Current: "${metaDesc.slice(0, 80)}${metaDesc.length > 80 ? '…' : ''}". Rewrite to 145-155 characters.`,
      impactScore: 0.45, confidence: 0.9, canAutoFix: true,
      codePatch: `<meta name="description" content="<!-- 145-155 chars, keyword-rich, with a call to action -->" />`,
    })
  }

  // ── SEO: generic / default OG image ─────────────────────────────────────────
  if (ogImage && /bolt\.new|og_default|placeholder/i.test(ogImage)) {
    insights.push({
      agent: 'SEO Intelligence Agent', category: 'seo',
      title: 'Open Graph image is a default placeholder',
      description: `og:image points to "${ogImage}" — a generic placeholder. When your site is shared on social media, it shows a boilerplate image instead of your brand. Replace it with a 1200x630 branded image.`,
      impactScore: 0.5, confidence: 0.95, canAutoFix: true,
      codePatch: `<!-- Replace the og:image in your HTML <head> -->\n<meta property="og:image" content="${canonicalUrl}og-cover.png" />\n<meta property="og:title" content="${displayName}" />\n<meta property="og:description" content="${metaDesc ?? `Visit ${displayName}`}" />`,
    })
  } else if (!ogTitle) {
    insights.push({
      agent: 'SEO Intelligence Agent', category: 'seo',
      title: 'Missing Open Graph tags for social sharing',
      description: 'No og:title found. Links shared on social/WhatsApp will render without a rich preview, hurting click-through. Add og:title, og:description and og:image.',
      impactScore: 0.48, confidence: 0.9, canAutoFix: true,
      codePatch: `<meta property="og:title" content="${displayName}" />\n<meta property="og:description" content="${metaDesc ?? `Visit ${displayName}`}" />\n<meta property="og:image" content="${canonicalUrl}og-cover.png" />`,
    })
  }

  // ── SEO: SPA with no server-rendered content ────────────────────────────────
  if (isSpaShell) {
    insights.push({
      agent: 'SEO Intelligence Agent', category: 'seo',
      title: 'Page ships an empty HTML shell (client-only rendering)',
      description: 'The server returns an almost-empty <div id="root"></div> and renders everything with JavaScript. Search crawlers and social scrapers that don\'t execute JS see no content, headings, or links — severely limiting SEO. Consider SSR/SSG (e.g. migrate to Next.js) or pre-rendering for crawlable routes.',
      impactScore: 0.78, confidence: 0.85, canAutoFix: false,
    })
  }

  // ── SEO: no structured data ─────────────────────────────────────────────────
  if (!hasJsonLd) {
    insights.push({
      agent: 'SEO Intelligence Agent', category: 'seo',
      title: 'No structured data (JSON-LD) found',
      description: 'Adding schema.org JSON-LD (Organization, WebSite, BreadcrumbList) lets Google show rich snippets which lift organic CTR 15-20%.',
      impactScore: 0.42, confidence: 0.82, canAutoFix: true,
      codePatch: `<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "${displayName}",\n  "url": "${canonicalUrl}"\n}\n</script>`,
    })
  }

  // ── Performance: TTFB ───────────────────────────────────────────────────────
  if (ttfbMs > 800) {
    const impact = Math.min(0.9, 0.4 + (ttfbMs - 800) / 4000)
    insights.push({
      agent: 'Performance Intelligence Agent', category: 'performance',
      title: `Slow server response — TTFB is ${ttfbMs}ms (target < 800ms)`,
      description: `Time to first byte measured at ${ttfbMs}ms. Google uses TTFB as a Core Web Vitals signal. For hosted sites this usually means a cold serverless function or missing edge caching. Enable edge caching / ISR or move static assets to a CDN.`,
      impactScore: Math.round(impact * 100) / 100, confidence: 0.9, canAutoFix: false,
    })
  }

  // ── Accessibility: images missing alt ───────────────────────────────────────
  if (imgMissingAlt > 0) {
    insights.push({
      agent: 'UX Intelligence Agent', category: 'accessibility',
      title: `${imgMissingAlt} image${imgMissingAlt > 1 ? 's' : ''} missing alt text`,
      description: `${imgMissingAlt} of ${imgCount} <img> tags have no alt attribute. Screen readers can't describe them, and you lose image-search traffic. Add descriptive alt text to each.`,
      impactScore: 0.35, confidence: 0.95, canAutoFix: true,
      codePatch: `<!-- Every <img> needs descriptive alt text, e.g.: -->\n<img src="/hero.jpg" alt="Brief description of what the image shows" />`,
    })
  }

  // ── Accessibility: missing viewport ─────────────────────────────────────────
  if (!hasViewport) {
    insights.push({
      agent: 'UX Intelligence Agent', category: 'accessibility',
      title: 'Missing mobile viewport meta tag',
      description: 'No <meta name="viewport"> found. The site will not scale correctly on mobile devices, hurting both UX and mobile search ranking.',
      impactScore: 0.6, confidence: 0.98, canAutoFix: true,
      codePatch: `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`,
    })
  }

  // ── SEO: canonical ──────────────────────────────────────────────────────────
  if (!hasCanonical) {
    insights.push({
      agent: 'SEO Intelligence Agent', category: 'seo',
      title: 'No canonical URL declared',
      description: 'Without a <link rel="canonical">, duplicate URLs (with query strings, trailing slashes, www vs non-www) split your ranking signals.',
      impactScore: 0.38, confidence: 0.85, canAutoFix: true,
      codePatch: `<link rel="canonical" href="${canonicalUrl}" />`,
    })
  }

  // ── Performance: heavy HTML ─────────────────────────────────────────────────
  if (htmlKb > 200) {
    insights.push({
      agent: 'Performance Intelligence Agent', category: 'performance',
      title: `HTML document is large (${htmlKb}KB)`,
      description: `The initial HTML payload is ${htmlKb}KB. Over 200KB suggests inline scripts or large data payloads embedded in the page. Move scripts to external files and defer non-critical data fetching.`,
      impactScore: 0.4, confidence: 0.8, canAutoFix: false,
    })
  }

  // ── SEO: H1 count ───────────────────────────────────────────────────────────
  if (h1Count === 0 && !isSpaShell) {
    insights.push({
      agent: 'SEO Intelligence Agent', category: 'seo',
      title: 'No H1 heading found on the page',
      description: 'Every page should have exactly one H1 tag that describes the page topic. Search engines use H1 as a primary ranking signal.',
      impactScore: 0.55, confidence: 0.9, canAutoFix: true,
      codePatch: `<!-- Add one H1 near the top of your main content -->\n<h1>Your primary page heading</h1>`,
    })
  } else if (h1Count > 1) {
    insights.push({
      agent: 'SEO Intelligence Agent', category: 'seo',
      title: `Multiple H1 tags found (${h1Count})`,
      description: `The page has ${h1Count} H1 headings. Use exactly one H1 per page; demote the others to H2 or H3.`,
      impactScore: 0.3, confidence: 0.85, canAutoFix: false,
    })
  }

  // Sort by impact, highest first
  insights.sort((a, b) => b.impactScore - a.impactScore)

  return { url, ttfbMs, totalMs, htmlKb, insights, signals }
}
