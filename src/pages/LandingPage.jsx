import React from 'react';
import { CREATOR_PROFILE, SUPERVISOR_PROFILE } from '../config/creatorProfile';

const FEATURES = [
  {
    tag: 'INTEGRATORS',
    title: 'Multi-Method Numerical Solver',
    description:
      'Switch live between Forward Euler, Classical RK4, symplectic Velocity Verlet, 4th-order Yoshida composition, and Adaptive Step-Doubling RK4 with explicit softening control.',
  },
  {
    tag: 'DYNAMICS & CHAOS',
    title: 'Chaos Lab & Tangent Lyapunov',
    description:
      'Run twin-trajectory perturbation experiments and variational tangent-space integration to measure finite-time Lyapunov divergence and phase-space sensitivity.',
  },
  {
    tag: 'PHASE SPACE',
    title: 'Poincaré Sections & Periodic Orbits',
    description:
      'Capture y = 0 plane crossings with substep root refinement, inspect monodromy stability residuals, and compare Figure-8 and Lagrange equilateral equilibria.',
  },
  {
    tag: 'CONSERVATION',
    title: 'Real-Time Invariant Diagnostics',
    description:
      'Track relative total energy drift, linear and angular momentum conservation, center-of-mass stability, and pairwise separations in dimensionless or AU/yr units.',
  },
  {
    tag: '3D WORKBENCH',
    title: 'Interactive Three.js Viewport',
    description:
      'Explore 3D trajectories, orbital trails, velocity vectors, Lagrange L1–L5 markers, and a Newtonian scalar potential relief grid offloaded cleanly from the physics worker.',
  },
  {
    tag: 'REPRODUCIBILITY',
    title: 'Experiment Manifests & AI Copilot',
    description:
      'Export and reload versioned JSON experiment manifests, run integrator comparisons, and query the optional AI Copilot for guided orbit setups.',
  },
];

const DOC_LINKS = [
  {
    title: 'GitHub Repository',
    subtitle: 'Source code, test suite, and build setup',
    href: CREATOR_PROFILE.githubRepoUrl,
  },
  {
    title: 'Scientific Baseline & Validation',
    subtitle: 'Force-law, convergence, and invariant verification reports',
    href: `${CREATOR_PROFILE.githubRepoUrl}/blob/main/docs/SCIENTIFIC_VALIDATION_REPORT.md`,
  },
  {
    title: 'Integrator Accuracy Report',
    subtitle: 'Order-of-accuracy refinement and symplectic energy behavior',
    href: `${CREATOR_PROFILE.githubRepoUrl}/blob/main/docs/INTEGRATOR_ACCURACY_REPORT.md`,
  },
  {
    title: 'Ephemeris & Reproducibility',
    subtitle: 'JPL DE441 subset provenance and manifest schema',
    href: `${CREATOR_PROFILE.githubRepoUrl}/blob/main/docs/EPHEMERIS_PROVENANCE.md`,
  },
];

const FAQS = [
  {
    q: 'What equations does Three-Body Dynamics solve?',
    a: 'The simulator integrates the classical Newtonian N-body equations of motion in 3D with optional Plummer gravitational softening (r² + ε²)⁻³/². Both total energy and variational derivatives use the exact same softening parameter so conservation diagnostics remain mathematically consistent.',
  },
  {
    q: 'Which numerical integrators are included?',
    a: 'You can compare Forward Euler (1st order), Velocity Verlet (2nd-order symplectic), Classical RK4 (4th order), Yoshida4 (4th-order symplectic composition), and Adaptive RK4 step-doubling with weighted RMS error control.',
  },
  {
    q: 'How are Lagrange points and CR3BP handled?',
    a: 'Collinear points L1–L3 are solved numerically via root-finding in the rotating barycentric frame, while L4 and L5 use exact equilateral geometry. The Circular Restricted Three-Body Problem (CR3BP) and Jacobi constant are gated to configurations that satisfy the restricted mass-ratio and circularity assumptions.',
  },
  {
    q: 'Is the SpaceGrid visualization General Relativity?',
    a: 'No. SpaceGrid renders a bounded visualization of the Newtonian scalar gravitational potential Φ(r) = −G Σ mᵢ / √(rᵢ² + ε²). It is a classical potential-relief aid, not a numerical solution of Einstein’s field equations.',
  },
  {
    q: 'Does the landing page load heavy 3D assets upfront?',
    a: 'No. The landing page at / is a lightweight semantic HTML/CSS shell. Three.js and the WebGL simulation workspace are lazy-loaded only when you launch /app.',
  },
];

export default function LandingPage({ onLaunch, onNavigate }) {
  const year = new Date().getFullYear();

  const handleRouteClick = (event, path) => {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    if (path === '/app' && typeof onLaunch === 'function') {
      event.preventDefault();
      onLaunch();
      return;
    }
    if (typeof onNavigate === 'function') {
      event.preventDefault();
      onNavigate(path);
    }
  };

  const handleLaunchClick = (event) => handleRouteClick(event, '/app');

  return (
    <div className="w-full h-[var(--app-height)] overflow-y-auto overflow-x-hidden bg-[#02040a] text-[#e2e8f0] selection:bg-cyan-400/20 selection:text-cyan-200">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.08),transparent_55%),radial-gradient(circle_at_80%_20%,rgba(59,130,246,0.06),transparent_40%)]" />

      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#02040a]/90 backdrop-blur-md">
        <nav
          aria-label="Primary Navigation"
          className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6"
        >
          <a
            href="/"
            className="flex items-center gap-2.5 text-sm font-bold tracking-[0.14em] text-white uppercase"
            style={{ fontFamily: "'Orbitron', 'Space Grotesk', sans-serif" }}
          >
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.85)]" />
            <span>Three-Body Dynamics</span>
          </a>

          <div className="hidden items-center gap-6 text-xs font-medium tracking-wide text-slate-300 md:flex">
            <a href="#overview" className="transition-colors hover:text-cyan-300">
              Overview
            </a>
            <a href="#features" className="transition-colors hover:text-cyan-300">
              Features
            </a>
            <a
              href="/learn"
              onClick={(e) => handleRouteClick(e, '/learn')}
              className="transition-colors hover:text-cyan-300"
            >
              Learn
            </a>
            <a
              href="/science"
              onClick={(e) => handleRouteClick(e, '/science')}
              className="transition-colors hover:text-cyan-300"
            >
              Science
            </a>
            <a
              href="/guide"
              onClick={(e) => handleRouteClick(e, '/guide')}
              className="transition-colors hover:text-cyan-300"
            >
              Guide
            </a>
            <a href="#creator" className="transition-colors hover:text-cyan-300">
              Creator
            </a>
            <a href="#faq" className="transition-colors hover:text-cyan-300">
              FAQ
            </a>
          </div>

          <a
            href="/app"
            onClick={handleLaunchClick}
            className="inline-flex items-center justify-center rounded-lg border border-cyan-400/50 bg-cyan-400/15 px-3.5 py-2 text-xs font-semibold tracking-wider text-cyan-200 uppercase transition hover:border-cyan-300 hover:bg-cyan-400/25 hover:text-white"
          >
            Launch Simulator
          </a>
        </nav>
      </header>

      <main className="relative z-10">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
          <div className="max-w-3xl">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-300">
              Computational Astrophysics Workbench
            </p>
            <h1
              className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl"
              style={{ fontFamily: "'Orbitron', 'Space Grotesk', sans-serif" }}
            >
              Three-Body Dynamics
            </h1>
            <p className="mt-5 text-base leading-relaxed text-slate-300 sm:text-lg">
              Interactive 3D numerical gravitational simulator and chaos analysis laboratory for the
              classical three-body problem. Compare symplectic and adaptive integrators, inspect
              Poincaré sections and Lyapunov divergence, and verify conservation laws in real time.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <a
                href="/app"
                onClick={handleLaunchClick}
                className="inline-flex items-center justify-center rounded-lg bg-cyan-400 px-6 py-3 text-sm font-bold tracking-wider text-slate-950 uppercase shadow-[0_0_24px_rgba(34,211,238,0.35)] transition hover:bg-cyan-300"
              >
                Launch 3D Simulator
              </a>
              <a
                href="/learn"
                onClick={(e) => handleRouteClick(e, '/learn')}
                className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-cyan-400/40 hover:bg-white/10"
              >
                Explore Physics Guides
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/10 pt-5 text-xs text-slate-400">
              <span>
                Created by <strong className="text-slate-200">{CREATOR_PROFILE.name}</strong>
              </span>
              <span>
                Academic Supervision:{' '}
                <strong className="text-slate-200">{SUPERVISOR_PROFILE.compactName}</strong>, IEHE
                Bhopal
              </span>
              <span className="font-mono text-cyan-300/90">RK4 · Verlet · Yoshida4 · CR3BP</span>
            </div>
          </div>
        </section>

        {/* Overview */}
        <section id="overview" className="border-t border-white/10 bg-white/[0.015] py-14">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">
                01 / Project Overview
              </p>
              <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                From Classical Mechanics to Reproducible Numerical Experiments
              </h2>
            </div>
            <div className="space-y-4 text-sm leading-relaxed text-slate-300 lg:col-span-7 sm:text-base">
              <p>
                Unlike the integrable two-body Kepler problem, three mutually gravitating masses
                generally admit no closed-form analytical solution. Small perturbations in initial
                positions or velocities can grow exponentially, leading to close encounters,
                ejections, or sensitive chaotic scattering.
              </p>
              <p>
                Three-Body Dynamics provides a dedicated browser-based environment to explore iconic
                solutions—including the Chenciner–Montgomery Figure-8 orbit, Lagrange equilateral
                configurations, restricted three-body regimes, and a Sun–Earth–Jupiter real-unit
                preset—while keeping numerical errors, softening assumptions, and conservation
                diagnostics explicitly visible.
              </p>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">
              02 / Capabilities
            </p>
            <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              Built for Computational Physics Study & Exploration
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((item) => (
              <article
                key={item.title}
                className="rounded-xl border border-white/10 bg-slate-950/60 p-5 transition hover:border-cyan-400/40"
              >
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-300">
                  {item.tag}
                </p>
                <h3 className="mt-2 text-lg font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Scientific Foundations */}
        <section id="science" className="border-t border-white/10 bg-white/[0.015] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">
                03 / Scientific Foundations
              </p>
              <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                Transparent Physical Model & Conservation Laws
              </h2>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-[#050a14] p-6">
                <h3 className="text-base font-semibold text-white">
                  Softened Newtonian Equations of Motion
                </h3>
                <p className="mt-3 rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-xs text-cyan-200 sm:text-sm">
                  aᵢ = G Σⱼ≠ᵢ mⱼ (rⱼ − rᵢ) / (|rⱼ − rᵢ|² + ε²)^(3/2)
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  Plummer softening length ε is stored consistently as ε² and threaded identically
                  through force evaluation, gravitational potential energy, and analytical
                  variational Jacobians. Setting ε = 0 recovers point-mass Newtonian gravity.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#050a14] p-6">
                <h3 className="text-base font-semibold text-white">
                  Auditable Invariants & Model Scope
                </h3>
                <ul className="mt-3 space-y-2.5 text-sm text-slate-300">
                  <li>
                    <strong className="text-white">Conserved quantities:</strong> Total mechanical
                    energy E, linear momentum P, angular momentum L, and center-of-mass R_CM.
                  </li>
                  <li>
                    <strong className="text-white">CR3BP validation:</strong> Jacobi constant C_J
                    is reported only when restricted mass-ratio and circular-primary assumptions hold.
                  </li>
                  <li>
                    <strong className="text-white">Scope clarity:</strong> Solar System presets are
                    three-body subsets initialized from JPL epoch data, not full planetary
                    ephemerides.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Creator & Academic Supervision */}
        <section id="creator" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">
              04 / Attribution & Supervision
            </p>
            <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              Creator & Academic Supervision
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <article className="rounded-xl border border-cyan-400/25 bg-slate-950/70 p-6">
              <div className="flex items-center gap-4">
                <div
                  aria-hidden="true"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-cyan-400/40 bg-cyan-400/15 font-mono text-sm font-bold text-cyan-200"
                >
                  {CREATOR_PROFILE.initials}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">{CREATOR_PROFILE.name}</h3>
                  <p className="text-xs font-medium text-cyan-300">{CREATOR_PROFILE.role}</p>
                </div>
              </div>
              <p className="mt-4 text-xs font-medium text-slate-400">
                {CREATOR_PROFILE.affiliation}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">{CREATOR_PROFILE.bio}</p>
              <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold">
                <a
                  href={CREATOR_PROFILE.githubProfileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-white/15 px-3 py-1.5 text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
                >
                  GitHub Profile
                </a>
                <a
                  href={CREATOR_PROFILE.githubRepoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-white/15 px-3 py-1.5 text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
                >
                  Project Repository
                </a>
              </div>
            </article>

            <article className="rounded-xl border border-white/15 bg-slate-950/70 p-6">
              <div className="flex items-center gap-4">
                <div
                  aria-hidden="true"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/5 font-mono text-sm font-bold text-slate-200"
                >
                  BS
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">{SUPERVISOR_PROFILE.name}</h3>
                  <p className="text-xs font-medium text-slate-300">
                    {SUPERVISOR_PROFILE.designation}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs font-medium text-slate-400">
                {SUPERVISOR_PROFILE.institution}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                {SUPERVISOR_PROFILE.supervisionNote} {SUPERVISOR_PROFILE.prospectusAreas}
              </p>
              <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold">
                <a
                  href={SUPERVISOR_PROFILE.institutionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-white/15 px-3 py-1.5 text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
                >
                  IEHE Official Website
                </a>
                <a
                  href={SUPERVISOR_PROFILE.prospectusUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-white/15 px-3 py-1.5 text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
                >
                  IEHE Prospectus 2025
                </a>
              </div>
            </article>
          </div>
        </section>

        {/* Documentation */}
        <section id="docs" className="border-t border-white/10 bg-white/[0.015] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">
                05 / Documentation & Verification
              </p>
              <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                Technical Reports & Open Source Artifacts
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {DOC_LINKS.map((doc) => (
                <a
                  key={doc.title}
                  href={doc.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group rounded-xl border border-white/10 bg-[#050a14] p-5 transition hover:border-cyan-400/40"
                >
                  <h3 className="text-base font-semibold text-white group-hover:text-cyan-300">
                    {doc.title} →
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-400">{doc.subtitle}</p>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
          <div className="mb-8">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">
              06 / Frequently Asked Questions
            </p>
            <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              Methodology & Usage Notes
            </h2>
          </div>

          <div className="space-y-3">
            {FAQS.map((item) => (
              <details
                key={item.q}
                className="group rounded-xl border border-white/10 bg-slate-950/70 px-5 py-4 open:border-cyan-400/40"
              >
                <summary className="cursor-pointer list-none text-sm font-semibold text-white sm:text-base">
                  <span className="flex items-center justify-between gap-4">
                    <span>{item.q}</span>
                    <span className="font-mono text-cyan-400 transition group-open:rotate-45">
                      +
                    </span>
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10 bg-[#02040a] py-10 text-xs text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <p className="font-medium text-slate-200">
              © {year} {CREATOR_PROFILE.name}. Three-Body Dynamics.
            </p>
            <p>
              Academic Project supervised by {SUPERVISOR_PROFILE.name},{' '}
              {SUPERVISOR_PROFILE.institution}.
            </p>
            <p className="text-[11px] text-slate-500">
              Built with React, Three.js, Vite, and open-source scientific libraries under their
              respective licenses.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="/app" onClick={handleLaunchClick} className="text-cyan-300 hover:underline">
              Launch Simulator
            </a>
            <a
              href="/learn"
              onClick={(e) => handleRouteClick(e, '/learn')}
              className="hover:text-slate-200"
            >
              Knowledge Centre
            </a>
            <a
              href="/science"
              onClick={(e) => handleRouteClick(e, '/science')}
              className="hover:text-slate-200"
            >
              Validation
            </a>
            <a
              href="/guide"
              onClick={(e) => handleRouteClick(e, '/guide')}
              className="hover:text-slate-200"
            >
              User Guide
            </a>
            <a
              href={CREATOR_PROFILE.githubRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-200"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
