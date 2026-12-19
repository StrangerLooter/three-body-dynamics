# Search Visibility Operations Guide & Owner Checklist

This guide covers the external platform setup and ongoing monitoring steps that require the project owner's accounts.

## 1. Google Search Console Setup
1. Open [Google Search Console](https://search.google.com/search-console) and add `https://three-body-dynamics.vercel.app` (URL-prefix or Domain property via DNS TXT record).
2. Verify ownership using your preferred method (DNS TXT record or temporary HTML verification file in `public/`).
3. Go to **Sitemaps** and submit:
   `https://three-body-dynamics.vercel.app/sitemap.xml`
4. Use **URL Inspection** on `/`, `/learn`, `/learn/figure-eight-orbit`, `/science`, and `/app` to confirm Googlebot renders the page cleanly and selects the matching canonical URL.
5. Check **Core Web Vitals** and **Page Indexing** monthly after deployment.

## 2. Bing Webmaster Tools & IndexNow
1. Open [Bing Webmaster Tools](https://www.bing.com/webmasters) and add `https://three-body-dynamics.vercel.app` (or import directly from Google Search Console).
2. Submit `https://three-body-dynamics.vercel.app/sitemap.xml` under **Sitemaps**.
3. **Optional IndexNow workflow (when publishing new pages):**
   - Generate an IndexNow key, host `<key>.txt` in `public/`, and ping `https://api.indexnow.org/indexnow` from a manual script or CI workflow only when public URLs are added or updated.
   - Never embed IndexNow management secrets in client-side JavaScript bundles.

## 3. Legitimate External Discovery Checklist
- Keep GitHub repository **About** metadata aligned (`https://three-body-dynamics.vercel.app/`, concise physics description, topics: `three-body-problem`, `celestial-mechanics`, `numerical-integration`, `threejs`, `physics-simulation`).
- Share original educational walkthroughs, screenshots, or demonstration videos in physics/astronomy education communities where relevant and permitted.
- Do not buy links, generate spam comments, or misrepresent the project as an official university service.

## 4. Repeatable Query Monitoring Template
Log monthly checks in a spreadsheet or markdown table:

| Date | Locale | Platform | Query | Appears? (Y/N) | URL Shown | Notes |
|---|---|---|---|---|---|---|
| YYYY-MM-DD | en-IN | Google Search | `three body dynamics simulator` | | | |
| YYYY-MM-DD | en-IN | Google Search | `figure-eight three-body orbit` | | | |
| YYYY-MM-DD | en-IN | Bing / Copilot | `RK4 vs Velocity Verlet orbital simulation` | | | |
| YYYY-MM-DD | en-IN | ChatGPT Search | `three-body problem educational simulator` | | | |
| YYYY-MM-DD | en-IN | Perplexity | `Newtonian three-body problem simulation` | | | |
