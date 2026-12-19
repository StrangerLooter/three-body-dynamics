import React from 'react';
import { CREATOR_PROFILE, SUPERVISOR_PROFILE } from '../config/creatorProfile';
import {
  GUIDE_PAGE_CONTENT,
  KNOWLEDGE_ARTICLES,
  SCIENCE_PAGE_CONTENT,
} from '../content/knowledgeRoutes';

function PageShell({ onNavigate, currentPath, children }) {
  const year = new Date().getFullYear();

  const handleLink = (e, path) => {
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    if (typeof onNavigate === 'function') {
      e.preventDefault();
      onNavigate(path);
    }
  };

  return (
    <div className="w-full h-[var(--app-height)] overflow-y-auto overflow-x-hidden bg-[#02040a] text-[#e2e8f0] selection:bg-cyan-400/20 selection:text-cyan-200">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#02040a]/90 backdrop-blur-md">
        <nav
          aria-label="Knowledge Centre Navigation"
          className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6"
        >
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className="flex items-center gap-2 text-sm font-bold tracking-[0.12em] text-white uppercase"
            style={{ fontFamily: "'Orbitron', 'Space Grotesk', sans-serif" }}
          >
            <span className="inline-block h-2 w-2 rounded-full bg-cyan-400" />
            <span>Three-Body Dynamics</span>
          </a>

          <div className="hidden items-center gap-5 text-xs font-medium text-slate-300 md:flex">
            <a
              href="/learn"
              onClick={(e) => handleLink(e, '/learn')}
              className={currentPath.startsWith('/learn') ? 'text-cyan-300' : 'hover:text-cyan-300'}
            >
              Knowledge Centre
            </a>
            <a
              href="/science"
              onClick={(e) => handleLink(e, '/science')}
              className={currentPath === '/science' ? 'text-cyan-300' : 'hover:text-cyan-300'}
            >
              Scientific Validation
            </a>
            <a
              href="/guide"
              onClick={(e) => handleLink(e, '/guide')}
              className={currentPath === '/guide' ? 'text-cyan-300' : 'hover:text-cyan-300'}
            >
              User Guide
            </a>
          </div>

          <a
            href="/app"
            onClick={(e) => handleLink(e, '/app')}
            className="inline-flex items-center justify-center rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-3.5 py-2 text-xs font-semibold tracking-wider text-cyan-200 uppercase transition hover:border-cyan-300 hover:bg-cyan-400/25 hover:text-white"
          >
            Launch Simulator
          </a>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">{children}</main>

      <footer className="border-t border-white/10 bg-[#02040a] py-8 text-xs text-slate-400">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © {year} {CREATOR_PROFILE.name} — Academic Project supervised by{' '}
            {SUPERVISOR_PROFILE.name}, IEHE Bhopal.
          </p>
          <div className="flex flex-wrap gap-4">
            <a href="/" onClick={(e) => handleLink(e, '/')} className="hover:text-slate-200">
              Home
            </a>
            <a
              href="/learn"
              onClick={(e) => handleLink(e, '/learn')}
              className="hover:text-slate-200"
            >
              Learn
            </a>
            <a
              href="/science"
              onClick={(e) => handleLink(e, '/science')}
              className="hover:text-slate-200"
            >
              Science
            </a>
            <a
              href="/guide"
              onClick={(e) => handleLink(e, '/guide')}
              className="hover:text-slate-200"
            >
              Guide
            </a>
            <a
              href="/app"
              onClick={(e) => handleLink(e, '/app')}
              className="text-cyan-300 hover:underline"
            >
              Simulator
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function KnowledgePage({ pathname, onNavigate }) {
  const cleanPath = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;

  const handleLink = (e, path) => {
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    if (typeof onNavigate === 'function') {
      e.preventDefault();
      onNavigate(path);
    }
  };

  if (cleanPath === '/learn') {
    return (
      <PageShell onNavigate={onNavigate} currentPath={cleanPath}>
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-slate-400">
          <a href="/" onClick={(e) => handleLink(e, '/')} className="hover:text-cyan-300">
            Home
          </a>{' '}
          / <span className="text-slate-200">Knowledge Centre</span>
        </nav>

        <h1
          className="text-3xl font-extrabold text-white sm:text-4xl"
          style={{ fontFamily: "'Orbitron', 'Space Grotesk', sans-serif" }}
        >
          Physics Knowledge Centre
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-300">
          Concise undergraduate-level guides explaining the Newtonian three-body problem,
          symplectic integration, deterministic chaos, and how each concept maps to Three-Body
          Dynamics.
        </p>

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {KNOWLEDGE_ARTICLES.map((article) => (
            <article
              key={article.slug}
              className="flex flex-col justify-between rounded-xl border border-white/10 bg-slate-950/70 p-5 transition hover:border-cyan-400/40"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-300">
                  {article.category}
                </p>
                <h2 className="mt-2 text-lg font-bold text-white">
                  <a
                    href={article.path}
                    onClick={(e) => handleLink(e, article.path)}
                    className="hover:text-cyan-300"
                  >
                    {article.title}
                  </a>
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{article.summary}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-white/5">
                <a
                  href={article.path}
                  onClick={(e) => handleLink(e, article.path)}
                  className="text-xs font-semibold uppercase tracking-wider text-cyan-300 hover:underline"
                >
                  Read Guide →
                </a>
              </div>
            </article>
          ))}
        </div>
      </PageShell>
    );
  }

  if (cleanPath === '/science') {
    return (
      <PageShell onNavigate={onNavigate} currentPath={cleanPath}>
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-slate-400">
          <a href="/" onClick={(e) => handleLink(e, '/')} className="hover:text-cyan-300">
            Home
          </a>{' '}
          / <span className="text-slate-200">Scientific Validation</span>
        </nav>

        <h1
          className="text-3xl font-extrabold text-white sm:text-4xl"
          style={{ fontFamily: "'Orbitron', 'Space Grotesk', sans-serif" }}
        >
          {SCIENCE_PAGE_CONTENT.title}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-300">
          {SCIENCE_PAGE_CONTENT.summary}
        </p>

        <section className="mt-8 rounded-xl border border-white/10 bg-[#050a14] p-6">
          <h2 className="text-lg font-bold text-white">Monitored Conservation Diagnostics</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-300">
            {SCIENCE_PAGE_CONTENT.invariants.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="mt-6 space-y-4">
          <h2 className="text-lg font-bold text-white">Explicit Scientific Disclaimers</h2>
          {SCIENCE_PAGE_CONTENT.disclaimers.map((d) => (
            <div key={d.label} className="rounded-xl border border-amber-400/20 bg-slate-950/70 p-5">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
                {d.label}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{d.text}</p>
            </div>
          ))}
        </section>
      </PageShell>
    );
  }

  if (cleanPath === '/guide') {
    return (
      <PageShell onNavigate={onNavigate} currentPath={cleanPath}>
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-slate-400">
          <a href="/" onClick={(e) => handleLink(e, '/')} className="hover:text-cyan-300">
            Home
          </a>{' '}
          / <span className="text-slate-200">User Guide</span>
        </nav>

        <h1
          className="text-3xl font-extrabold text-white sm:text-4xl"
          style={{ fontFamily: "'Orbitron', 'Space Grotesk', sans-serif" }}
        >
          {GUIDE_PAGE_CONTENT.title}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-300">
          {GUIDE_PAGE_CONTENT.summary}
        </p>

        <div className="mt-8 space-y-6">
          {GUIDE_PAGE_CONTENT.sections.map((sec) => (
            <section key={sec.heading} className="rounded-xl border border-white/10 bg-[#050a14] p-6">
              <h2 className="text-lg font-bold text-white">{sec.heading}</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-300">
                {sec.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="mt-8">
          <a
            href="/app"
            onClick={(e) => handleLink(e, '/app')}
            className="inline-flex items-center justify-center rounded-lg bg-cyan-400 px-6 py-3 text-sm font-bold tracking-wider text-slate-950 uppercase transition hover:bg-cyan-300"
          >
            Open 3D Simulator Workbench
          </a>
        </div>
      </PageShell>
    );
  }

  const article = KNOWLEDGE_ARTICLES.find((a) => a.path === cleanPath) || KNOWLEDGE_ARTICLES[0];

  return (
    <PageShell onNavigate={onNavigate} currentPath={article.path}>
      <nav aria-label="Breadcrumb" className="mb-4 text-xs text-slate-400">
        <a href="/" onClick={(e) => handleLink(e, '/')} className="hover:text-cyan-300">
          Home
        </a>{' '}
        /{' '}
        <a href="/learn" onClick={(e) => handleLink(e, '/learn')} className="hover:text-cyan-300">
          Knowledge Centre
        </a>{' '}
        / <span className="text-slate-200">{article.title}</span>
      </nav>

      <article>
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">
          {article.category}
        </p>
        <h1
          className="mt-2 text-3xl font-extrabold text-white sm:text-4xl"
          style={{ fontFamily: "'Orbitron', 'Space Grotesk', sans-serif" }}
        >
          {article.title}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-300">{article.summary}</p>

        <section className="mt-6 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.06] p-5">
          <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-cyan-300">
            Summary Answer
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-100 sm:text-base">
            {article.directAnswer}
          </p>
        </section>

        {article.equation && (
          <div className="mt-6 rounded-xl border border-white/10 bg-black/50 p-4 font-mono text-sm text-cyan-200">
            {article.equation}
          </div>
        )}

        {article.table && (
          <div className="mt-6 overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-white/5 text-slate-200">
                <tr>
                  {article.table.headers.map((h) => (
                    <th key={h} className="px-4 py-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 bg-[#050a14] text-slate-300">
                {article.table.rows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, idx) => (
                      <td
                        key={`${row[0]}-${idx}`}
                        className={idx === 0 ? 'px-4 py-3 font-semibold text-white' : 'px-4 py-3'}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-8 space-y-6">
          {article.sections.map((sec) => (
            <section key={sec.heading}>
              <h2 className="text-xl font-bold text-white">{sec.heading}</h2>
              {sec.paragraphs.map((p, idx) => (
                <p key={idx} className="mt-2.5 text-sm leading-relaxed text-slate-300 sm:text-base">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>

        <aside className="mt-8 rounded-xl border border-amber-400/25 bg-amber-400/[0.04] p-5">
          <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-amber-300">
            Scope & Modeling Caveat
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">{article.caveat}</p>
        </aside>

        <section className="mt-8 border-t border-white/10 pt-6">
          <h2 className="text-base font-bold text-white">References & Further Reading</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs text-slate-400 sm:text-sm">
            {article.references.map((ref) => (
              <li key={ref}>{ref}</li>
            ))}
          </ul>
        </section>

        <section className="mt-8 flex flex-wrap items-center gap-3 border-t border-white/10 pt-6">
          <a
            href="/app"
            onClick={(e) => handleLink(e, '/app')}
            className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-950 hover:bg-cyan-300"
          >
            Try in 3D Simulator
          </a>
          <a
            href="/learn"
            onClick={(e) => handleLink(e, '/learn')}
            className="rounded-lg border border-white/15 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400/40"
          >
            All Physics Guides
          </a>
        </section>
      </article>
    </PageShell>
  );
}
