/**
 * Post-build SEO route emitter.
 * Generates static HTML shells in dist/<route>/index.html with route-specific
 * <title>, <meta name="description">, <link rel="canonical">, og:*, twitter:*,
 * and crawlable <noscript> summary text for non-JS scrapers and crawlers.
 */
import fs from 'fs';
import path from 'path';
import {
  GUIDE_PAGE_CONTENT,
  KNOWLEDGE_ARTICLES,
  SCIENCE_PAGE_CONTENT,
  STATIC_ROUTE_META,
} from '../src/content/knowledgeRoutes.js';

const distDir = path.resolve(process.cwd(), 'dist');
const templatePath = path.join(distDir, 'index.html');

if (!fs.existsSync(templatePath)) {
  console.error('❌ dist/index.html not found. Run vite build first.');
  process.exit(1);
}

const templateHtml = fs.readFileSync(templatePath, 'utf8');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildRouteHtml(meta, noscriptSummary) {
  let html = templateHtml;
  const safeTitle = escapeHtml(meta.title);
  const safeDesc = escapeHtml(meta.description);
  const safeCanonical = escapeHtml(meta.canonical);

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/i,
    `<link rel="canonical" href="${safeCanonical}" />`
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/i,
    `<meta property="og:url" content="${safeCanonical}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );

  if (noscriptSummary) {
    html = html.replace(
      '<div id="root"></div>',
      `<div id="root"></div><noscript><main style="max-width:800px;margin:2rem auto;padding:1rem;color:#e2e8f0;font-family:sans-serif"><h1>${safeTitle}</h1><p>${escapeHtml(
        noscriptSummary
      )}</p></main></noscript>`
    );
  }

  return html;
}

const routesToEmit = [
  {
    routePath: '/app',
    meta: STATIC_ROUTE_META['/app'],
    summary: STATIC_ROUTE_META['/app'].description,
  },
  {
    routePath: '/learn',
    meta: STATIC_ROUTE_META['/learn'],
    summary: STATIC_ROUTE_META['/learn'].description,
  },
  {
    routePath: '/science',
    meta: STATIC_ROUTE_META['/science'],
    summary: `${SCIENCE_PAGE_CONTENT.summary} ${SCIENCE_PAGE_CONTENT.disclaimers.map((d) => d.text).join(' ')}`,
  },
  {
    routePath: '/guide',
    meta: STATIC_ROUTE_META['/guide'],
    summary: GUIDE_PAGE_CONTENT.summary,
  },
  ...KNOWLEDGE_ARTICLES.map((a) => ({
    routePath: a.path,
    meta: {
      title: a.metaTitle,
      description: a.metaDescription,
      canonical: `https://three-body-dynamics.vercel.app${a.path}`,
    },
    summary: `${a.summary} ${a.directAnswer}`,
  })),
];

for (const item of routesToEmit) {
  const relDir = item.routePath.replace(/^\//, '');
  const outDir = path.join(distDir, relDir);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), buildRouteHtml(item.meta, item.summary), 'utf8');
}

console.log(`✅ Emitted route-specific SEO HTML shells for ${routesToEmit.length} routes.`);
