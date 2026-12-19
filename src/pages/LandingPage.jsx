import React, { useRef, useState } from 'react';
import dynamicsNebula from '../assets/dynamics-nebula.png';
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
      'Export versioned JSON manifests, generate compact shareable experiment links (#sim=v1:...), and query the optional AI Copilot for guided orbit setups.',
  },
];

const DOC_LINKS = [
  {
    title: 'Physics Knowledge Centre',
    subtitle: 'Undergraduate guides on three-body equations, chaos, integrators & Lagrange points',
    href: '/learn',
    internal: true,
  },
  {
    title: 'Scientific Validation & Limitations',
    subtitle: 'Conservation diagnostics, CR3BP validity gating & SpaceGrid scope',
    href: '/science',
    internal: true,
  },
  {
    title: 'Simulator User Guide',
    subtitle: 'Presets, keyboard shortcuts, Chaos Lab & manifest workflows',
    href: '/guide',
    internal: true,
  },
  {
    title: 'GitHub Repository',
    subtitle: 'Source code, test suite, and technical documentation',
    href: CREATOR_PROFILE.githubRepoUrl,
    internal: false,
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
    a: 'No. The landing page at / is a lightweight semantic shell. Three.js and the WebGL simulation workspace are lazy-loaded only when you launch /app.',
  },
];

export default function LandingPage({ onLaunch, onNavigate }) {
  const [showMore, setShowMore] = useState(false);
  const detailsRef = useRef(null);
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

  const handleToggleMore = () => {
    setShowMore((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => {
          detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
      return next;
    });
  };

  return (
    <div className="w-full h-[var(--app-height)] overflow-y-auto overflow-x-hidden bg-black text-slate-200 selection:bg-cyan-400/20 selection:text-cyan-200">
      {/* ───────────────────────────────────────────────────────────── */}
      {/* FIRST SCREEN: CLASSIC WELCOME HERO VIEW (DEFAULT VIEW)        */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="w-full min-h-[var(--app-height)] bg-black flex flex-col justify-between items-center text-center px-4 sm:px-8 py-6 relative overflow-hidden font-mono">
        {/* Background ambient lighting - Deep cosmic glow */}
        <div
          className="absolute inset-0 pointer-events-none z-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 48%, rgba(13, 30, 60, 0.45) 0%, rgba(20, 10, 45, 0.25) 40%, rgba(0, 0, 0, 0.95) 75%, #000000 100%)',
          }}
        />

        {/* Subtle cosmic particles / stars overlay */}
        <div
          className="absolute inset-0 pointer-events-none opacity-40 z-0"
          style={{
            backgroundImage:
              'radial-gradient(1.5px 1.5px at 15% 25%, #ffffff, transparent), radial-gradient(1.5px 1.5px at 75% 15%, #38bdf8, transparent), radial-gradient(1px 1px at 85% 70%, #ffffff, transparent), radial-gradient(1px 1px at 30% 80%, #a855f7, transparent), radial-gradient(1.5px 1.5px at 50% 10%, #ffffff, transparent), radial-gradient(1px 1px at 65% 55%, #f97316, transparent), radial-gradient(1px 1px at 20% 65%, #38bdf8, transparent)',
          }}
        />

        {/* 1. TOP NAVBAR */}
        <header className="w-full max-w-7xl mx-auto flex items-center justify-between gap-2 z-20 pt-1">
          <a
            href="/"
            className="flex items-center gap-2.5 sm:gap-3.5 group cursor-pointer min-w-0"
          >
            <div className="relative w-8 h-8 sm:w-9 sm:h-9 shrink-0 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-cyan-400/20 blur-md group-hover:bg-cyan-400/40 transition-all duration-300" />
              <svg
                className="w-7 h-7 sm:w-8 sm:h-8 text-cyan-400 relative z-10 transition-transform duration-700 group-hover:rotate-180"
                viewBox="0 0 100 100"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <circle cx="50" cy="50" r="5" fill="#22d3ee" />
                <path
                  d="M50 15 C68 15 82 28 85 45 C86 52 82 56 76 54 C68 51 64 42 58 35 C52 28 42 28 35 32 C28 36 24 45 25 54 C26 68 37 80 50 85 C65 91 80 84 86 72"
                  stroke="#22d3ee"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d="M50 85 C32 85 18 72 15 55 C14 48 18 44 24 46 C32 49 36 58 42 65 C48 72 58 72 65 68 C72 64 76 55 75 46 C74 32 63 20 50 15"
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  opacity="0.85"
                />
                <path
                  d="M20 35 C28 22 45 15 62 18 C78 21 88 35 88 50 C88 65 76 78 60 82"
                  stroke="#06b6d4"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray="4 6"
                  opacity="0.7"
                />
              </svg>
            </div>
            <span className="text-white text-[10px] sm:text-sm font-semibold tracking-[0.16em] sm:tracking-[0.24em] uppercase font-mono truncate">
              THREE-BODY DYNAMICS
            </span>
          </a>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <a
              href={CREATOR_PROFILE.githubRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              id="nav-github-btn"
              className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-full bg-[#0c1017] hover:bg-[#161b22] text-white border border-white/20 hover:border-white/40 text-xs sm:text-sm font-sans font-medium transition-all duration-200 shadow-sm cursor-pointer"
            >
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
              </svg>
              <span>GitHub</span>
            </a>

            <a
              href="/app"
              onClick={handleLaunchClick}
              id="nav-launch-btn"
              className="flex items-center gap-1.5 px-3.5 sm:px-5 py-2 rounded-full bg-[#00d2ff] hover:bg-[#38bdf8] text-black font-semibold text-xs sm:text-sm shadow-[0_0_20px_rgba(0,210,255,0.7)] hover:shadow-[0_0_30px_rgba(0,210,255,0.95)] active:scale-95 transition-all duration-200 cursor-pointer font-sans"
            >
              <span>Launch Simulation</span>
              <span className="text-sm font-bold">→</span>
            </a>
          </div>
        </header>

        {/* 2. HERO CENTER CONTENT */}
        <main className="flex flex-col items-center justify-center flex-1 z-10 max-w-4xl mx-auto my-auto py-8 w-full">
          <div className="text-[10px] sm:text-xs tracking-[0.3em] sm:tracking-[0.42em] text-slate-300 uppercase font-mono font-medium mb-4 sm:mb-6">
            EXPLORE &nbsp;·&nbsp; SIMULATE &nbsp;·&nbsp; LEARN &nbsp;·&nbsp; DISCOVER
          </div>

          <h1 className="flex flex-col items-center justify-center mb-6 select-none">
            <span className="font-orbitron font-black text-4xl sm:text-7xl md:text-8xl lg:text-[98px] tracking-wider text-white leading-none drop-shadow-[0_4px_30px_rgba(255,255,255,0.3)]">
              THREE-BODY
            </span>
            <span
              className="font-orbitron font-black text-4xl sm:text-7xl md:text-8xl lg:text-[98px] tracking-wider leading-none mt-1 sm:mt-2"
              style={{
                backgroundImage: `url(${dynamicsNebula})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                color: 'transparent',
                filter:
                  'drop-shadow(0 0 35px rgba(121, 40, 202, 0.5)) drop-shadow(0 0 20px rgba(0, 210, 255, 0.4))',
              }}
            >
              DYNAMICS
            </span>
          </h1>

          <p className="text-slate-300 text-xs sm:text-sm md:text-base max-w-xl mx-auto mb-8 font-light leading-relaxed tracking-wide px-2">
            A high-precision 3D numerical laboratory for classical gravitational dynamics,
            <br className="hidden sm:inline" /> chaotic sensitivity, and Newtonian potential relief.
          </p>

          {/* Big Center CTA Button: ENTER SIMULATION */}
          <a
            href="/app"
            onClick={handleLaunchClick}
            className="relative group cursor-pointer inline-block"
          >
            <div
              className="p-[1.5px] rounded-full transition-all duration-300 group-hover:scale-105"
              style={{
                background:
                  'linear-gradient(90deg, #00d2ff 0%, #38bdf8 30%, #a855f7 70%, #ec4899 100%)',
                boxShadow:
                  '0 0 25px rgba(0, 210, 255, 0.4), 0 0 45px rgba(168, 85, 247, 0.35)',
              }}
            >
              <div className="flex items-center gap-3 sm:gap-3.5 pl-2 pr-5 sm:pr-6 py-2 rounded-full bg-[#050914] transition-colors group-hover:bg-[#080e1e]">
                <div
                  className="w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-transform group-hover:scale-110"
                  style={{
                    background: 'linear-gradient(135deg, #00d2ff 0%, #38bdf8 100%)',
                    boxShadow: '0 0 18px rgba(0, 210, 255, 0.8)',
                  }}
                >
                  <svg className="w-4 h-4 fill-white ml-0.5" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </div>
                <span className="text-white font-mono font-bold text-xs sm:text-sm tracking-[0.2em] sm:tracking-[0.24em] uppercase">
                  ENTER SIMULATION
                </span>
                <span className="text-slate-300 font-mono text-base transition-transform group-hover:translate-x-1.5 duration-200">
                  →
                </span>
              </div>
            </div>
          </a>

          {/* View More Toggle Button */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleToggleMore}
              aria-expanded={showMore}
              aria-controls="landing-details-drawer"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-slate-300 transition hover:border-cyan-400/50 hover:bg-cyan-400/10 hover:text-cyan-200 cursor-pointer"
            >
              <span>{showMore ? 'Hide Details' : 'View More'}</span>
              <span className="text-cyan-300">{showMore ? '↑' : '↓'}</span>
            </button>
          </div>
        </main>

        {/* 3. HERO FOOTER ATTRIBUTION */}
        <footer className="w-full max-w-4xl mx-auto flex flex-col items-center z-20 pb-2">
          <div className="flex items-center justify-center gap-4 w-full max-w-md mb-2.5">
            <div
              className="h-[1px] flex-1"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(6, 182, 212, 0.4) 60%, rgba(6, 182, 212, 0.8) 100%)',
              }}
            />
            <span className="text-[11px] tracking-[0.35em] text-slate-300 uppercase font-mono font-semibold">
              CREATED BY
            </span>
            <div
              className="h-[1px] flex-1"
              style={{
                background:
                  'linear-gradient(90deg, rgba(6, 182, 212, 0.8) 0%, rgba(6, 182, 212, 0.4) 40%, transparent 100%)',
              }}
            />
          </div>

          <div className="text-[11px] sm:text-xs tracking-[0.18em] sm:tracking-[0.22em] text-slate-300 uppercase font-mono font-medium flex flex-wrap justify-center items-center gap-x-3 gap-y-1">
            <span className="text-cyan-300">{CREATOR_PROFILE.name.toUpperCase()}</span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">
              SUPERVISED BY {SUPERVISOR_PROFILE.compactName.toUpperCase()} (IEHE BHOPAL)
            </span>
          </div>
        </footer>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* EXPANDABLE DETAILS ("VIEW MORE" SECTION)                      */}
      {/* ───────────────────────────────────────────────────────────── */}
      {showMore && (
        <div
          id="landing-details-drawer"
          ref={detailsRef}
          className="relative z-10 border-t border-white/10 bg-[#02040a] text-[#e2e8f0] font-sans"
        >
          {/* Overview */}
          <section id="overview" className="border-b border-white/10 bg-white/[0.015] py-14">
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
                  Three-Body Dynamics provides a dedicated browser-based environment to explore
                  iconic solutions—including the Chenciner–Montgomery Figure-8 orbit, Lagrange
                  equilateral configurations, restricted three-body regimes, and a Sun–Earth–Jupiter
                  real-unit preset—while keeping numerical errors, softening assumptions, and
                  conservation diagnostics explicitly visible.
                </p>
              </div>
            </div>
          </section>

          {/* Features */}
          <section id="features" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="mb-8 max-w-2xl">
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
          <section id="science" className="border-t border-white/10 bg-white/[0.015] py-14">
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
                      <strong className="text-white">CR3BP validation:</strong> Jacobi constant
                      C_J is reported only when restricted mass-ratio and circular-primary
                      assumptions hold.
                    </li>
                    <li>
                      <strong className="text-white">Scope clarity:</strong> Solar System presets
                      are three-body subsets initialized from JPL epoch data, not full planetary
                      ephemerides.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* Creator & Academic Supervision */}
          <section id="creator" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="mb-8 max-w-2xl">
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

          {/* Documentation & Knowledge Centre */}
          <section id="docs" className="border-t border-white/10 bg-white/[0.015] py-14">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div className="mb-8 max-w-2xl">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-cyan-400">
                  05 / Knowledge Centre & Documentation
                </p>
                <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                  Physics Guides, Validation & Technical Reports
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {DOC_LINKS.map((doc) => (
                  <a
                    key={doc.title}
                    href={doc.href}
                    onClick={doc.internal ? (e) => handleRouteClick(e, doc.href) : undefined}
                    target={doc.internal ? undefined : '_blank'}
                    rel={doc.internal ? undefined : 'noopener noreferrer'}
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
          <section id="faq" className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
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

          {/* Detailed Footer */}
          <footer className="border-t border-white/10 bg-[#02040a] py-8 text-xs text-slate-400">
            <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="space-y-1">
                <p className="font-medium text-slate-200">
                  © {year} {CREATOR_PROFILE.name}. Three-Body Dynamics.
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
                <button
                  type="button"
                  onClick={() => setShowMore(false)}
                  className="text-slate-300 hover:text-cyan-300 cursor-pointer"
                >
                  Hide Details ↑
                </button>
              </div>
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}
