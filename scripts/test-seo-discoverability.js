/**
 * Master Prompt XIV — Technical SEO & AI Discoverability Test Suite
 */
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import {
  KNOWLEDGE_ARTICLES,
  SITE_ORIGIN,
  STATIC_ROUTE_META,
  getRouteMetadata,
} from '../src/content/knowledgeRoutes.js';

const root = process.cwd();
console.log('🧪 Starting Master Prompt XIV SEO & Discoverability Test Suite...\n');

// 1. Verify robots.txt
const robots = fs.readFileSync(path.join(root, 'public/robots.txt'), 'utf8');
assert.ok(robots.includes('Allow: /'), 'robots.txt must allow /');
assert.ok(robots.includes('Disallow: /api/'), 'robots.txt must disallow /api/');
assert.ok(robots.includes('OAI-SearchBot'), 'robots.txt must configure OAI-SearchBot');
assert.ok(robots.includes('Claude-SearchBot'), 'robots.txt must configure Claude-SearchBot');
assert.ok(robots.includes('PerplexityBot'), 'robots.txt must configure PerplexityBot');
assert.ok(robots.includes(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`), 'robots.txt must declare sitemap');
console.log('  ✅ PASS: robots.txt crawler rules and sitemap directive verified');

// 2. Verify sitemap.xml matches all canonical routes
const sitemap = fs.readFileSync(path.join(root, 'public/sitemap.xml'), 'utf8');
const locMatches = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
const expectedUrls = [
  ...Object.values(STATIC_ROUTE_META).map((m) => m.canonical),
  ...KNOWLEDGE_ARTICLES.map((a) => `${SITE_ORIGIN}${a.path}`),
];
assert.strictEqual(new Set(locMatches).size, locMatches.length, 'sitemap URLs must be unique');
for (const url of expectedUrls) {
  assert.ok(locMatches.includes(url), `sitemap.xml missing canonical URL: ${url}`);
}
console.log(`  ✅ PASS: sitemap.xml verified with ${locMatches.length} canonical URLs`);

// 3. Verify unique titles, descriptions, and canonicals per route
const allPaths = [...Object.keys(STATIC_ROUTE_META), ...KNOWLEDGE_ARTICLES.map((a) => a.path)];
const titles = new Set();
const descriptions = new Set();
for (const p of allPaths) {
  const meta = getRouteMetadata(p);
  assert.ok(meta.title && meta.title.length >= 20, `Route ${p} title too short`);
  assert.ok(meta.description && meta.description.length >= 60, `Route ${p} description too short`);
  assert.strictEqual(meta.canonical, `${SITE_ORIGIN}${p === '/' ? '/' : p}`);
  assert.ok(!titles.has(meta.title), `Duplicate title on route ${p}`);
  assert.ok(!descriptions.has(meta.description), `Duplicate description on route ${p}`);
  titles.add(meta.title);
  descriptions.add(meta.description);
}
console.log(`  ✅ PASS: Unique title, meta description & canonical verified across ${allPaths.length} routes`);

// 4. Verify index.html JSON-LD & absence of .glb preloads
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(!indexHtml.includes('.glb'), 'index.html must not preload heavy .glb assets');
const ldMatch = indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
assert.ok(ldMatch, 'index.html must contain JSON-LD');
const ld = JSON.parse(ldMatch[1]);
assert.strictEqual(ld['@type'], 'WebApplication');
assert.strictEqual(ld.author?.name, 'Ram Vishwakarma');
assert.strictEqual(ld.contributor?.name, 'Dr. Benoy Kumar Sinha');
console.log('  ✅ PASS: index.html JSON-LD schema & zero .glb preload verified');

// 5. Verify vercel.json preserves CSP and rewrites
const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const rewriteSources = (vercel.rewrites || []).map((r) => r.source);
for (const reqSource of ['/app', '/learn', '/learn/:slug', '/science', '/guide']) {
  assert.ok(rewriteSources.includes(reqSource), `vercel.json missing rewrite for ${reqSource}`);
}
const globalHeaders = vercel.headers?.find((h) => h.source === '/(.*)')?.headers || [];
const cspHeader = globalHeaders.find((h) => h.key === 'Content-Security-Policy');
assert.ok(cspHeader && cspHeader.value.includes("script-src 'self'"), 'CSP script-src must remain strict');
console.log('  ✅ PASS: vercel.json SPA rewrites & CSP headers intact');

console.log('\n🎉 All Master Prompt XIV SEO & Discoverability tests passed!\n');
