# Search Visibility & AI Discoverability Research

**Access Date:** 2026-12-19  
**Project:** Three-Body Dynamics (`https://three-body-dynamics.vercel.app`)

## 1. Google Search Central — AI Features & Traditional SEO
- **Sources reviewed:**
  - Google Search Central — AI Optimization Guide (`https://developers.google.com/search/docs/fundamentals/ai-optimization-guide`)
  - Google Search Central — SEO Starter Guide & JavaScript SEO Basics (`https://developers.google.com/search/docs/fundamentals/seo-starter-guide`, `https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics`)
- **Key findings:**
  - Google explicitly states that **standard SEO foundations govern eligibility** for AI Overviews and AI Mode; generative features retrieve pages from Google's core Search index (RAG / grounding + query fan-out).
  - **No special AI files (`llms.txt`) or artificial "content chunking" are required** for Google Search or Google's generative AI features.
  - **Practical consequence:** Focus on fast, crawlable HTML, unique titles/descriptions/canonicals per route, clear heading hierarchy, accurate visible text (not locked inside WebGL `<canvas>`), and people-first scientific explanations.

## 2. Microsoft Bing & IndexNow
- **Sources reviewed:**
  - Bing Webmaster Guidelines & IndexNow Documentation (`https://www.bing.com/webmasters/help/webmaster-guidelines-30fba23a`, `https://www.indexnow.org/documentation`)
- **Key findings:**
  - Bing recommends using **both** an XML sitemap (for comprehensive structural discovery) and **IndexNow** (for near-real-time notification of URL additions/updates via a root-hosted key file and API call).
  - **Practical consequence:** Maintain `public/sitemap.xml` with canonical URLs, verify in Bing Webmaster Tools (supports importing from Google Search Console), and document a secure manual/CI IndexNow workflow without exposing private API keys in client bundles.

## 3. AI Search & Crawler Policy (OpenAI, Anthropic, Perplexity)
- **Sources reviewed:**
  - OpenAI Crawlers (`platform.openai.com/docs/bots`): Distinguishes **`OAI-SearchBot`** (ChatGPT search indexing/citation), **`GPTBot`** (model training), and **`ChatGPT-User`** (on-demand user link fetching).
  - Anthropic Crawlers (`claude.com`): Distinguishes **`Claude-SearchBot`** (search quality/indexing), **`ClaudeBot`** (model training), and **`Claude-User`** (on-demand user fetching).
  - Perplexity Crawlers (`perplexity.ai`): Distinguishes **`PerplexityBot`** (search indexing/linking; not foundation model training) and **`Perplexity-User`** (on-demand user fetching).
- **Practical consequence:**
  - Allowing search-indexing bots (`OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`, `Googlebot`, `Bingbot`) on public educational pages (`/`, `/learn/*`, `/guide`, `/science`, `/app`) while blocking `/api/` preserves security and maximizes search visibility.
  - Note: Allowing a crawler enables eligibility and retrieval, **never** a guarantee of citation or ranking.
