import React, { Suspense, lazy, useEffect, useState } from 'react';
import LandingPage from './pages/LandingPage.jsx';
import KnowledgePage from './pages/KnowledgePage.jsx';
import { getRouteMetadata } from './content/knowledgeRoutes.js';

const SimulatorApp = lazy(() =>
  import('./App.jsx').catch((err) => {
    if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
      const flag = 'tbd_chunk_reloaded';
      if (!sessionStorage.getItem(flag)) {
        sessionStorage.setItem(flag, '1');
        window.location.reload();
        return new Promise(() => {});
      }
      sessionStorage.removeItem(flag);
    }
    throw err;
  })
);

function normalizePath(pathname) {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

function isAppRoute(pathname) {
  const clean = normalizePath(pathname);
  return clean === '/app' || clean.startsWith('/app/');
}

function isKnowledgeRoute(pathname) {
  const clean = normalizePath(pathname);
  return (
    clean === '/learn' ||
    clean.startsWith('/learn/') ||
    clean === '/science' ||
    clean === '/guide'
  );
}

function SimulatorLoadingFallback() {
  return (
    <div className="flex h-[var(--app-height)] w-full flex-col items-center justify-center bg-[#02040a] px-4 text-center text-slate-200">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-cyan-400/25 border-t-cyan-400" />
      <p className="mt-4 font-mono text-xs uppercase tracking-[0.22em] text-cyan-300">
        Initializing 3D Physics Workbench...
      </p>
    </div>
  );
}

export default function Root() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? normalizePath(window.location.pathname) : '/'
  );

  useEffect(() => {
    const handlePopState = () => {
      setPathname(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const meta = getRouteMetadata(pathname);
    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', meta.description);
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', meta.canonical);
  }, [pathname]);

  const navigate = (targetPath) => {
    const cleanTarget = normalizePath(targetPath);
    if (typeof window !== 'undefined' && normalizePath(window.location.pathname) !== cleanTarget) {
      window.history.pushState({}, '', cleanTarget);
      setPathname(cleanTarget);
    }
  };

  if (isAppRoute(pathname)) {
    return (
      <Suspense fallback={<SimulatorLoadingFallback />}>
        <SimulatorApp initialEntered={true} />
      </Suspense>
    );
  }

  if (isKnowledgeRoute(pathname)) {
    return <KnowledgePage pathname={pathname} onNavigate={navigate} />;
  }

  return <LandingPage onLaunch={() => navigate('/app')} onNavigate={navigate} />;
}
