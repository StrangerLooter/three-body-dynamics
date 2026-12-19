/**
 * Single source of truth for public educational & documentation routes,
 * SEO metadata, and scientifically audited content.
 * Zero heavy dependencies (no three.js, no katex).
 */

export const SITE_ORIGIN = 'https://three-body-dynamics.vercel.app';

export const STATIC_ROUTE_META = {
  '/': {
    title: 'Three-Body Dynamics — 3D Gravitational N-Body Simulator & Chaos Lab',
    description:
      'Interactive 3D numerical gravitational simulator for the classical Three-Body Problem by Ram Vishwakarma (IEHE Bhopal). Compare RK4, Velocity Verlet, Yoshida4, Lyapunov chaos, Poincaré sections, and conservation laws.',
    canonical: `${SITE_ORIGIN}/`,
  },
  '/app': {
    title: 'Launch 3D Simulator — Three-Body Dynamics',
    description:
      'Interactive WebGL 3D three-body gravitational workbench with RK4, Velocity Verlet, Yoshida4, Chaos Lab, Poincaré sections, and conservation telemetry.',
    canonical: `${SITE_ORIGIN}/app`,
  },
  '/learn': {
    title: 'Physics Knowledge Centre — Three-Body Dynamics',
    description:
      'Undergraduate-level guides on the Newtonian three-body problem, equations of motion, deterministic chaos, numerical integrators, Figure-8 orbit, and Lagrange points.',
    canonical: `${SITE_ORIGIN}/learn`,
  },
  '/science': {
    title: 'Scientific Validation & Limitations — Three-Body Dynamics',
    description:
      'Conservation diagnostics, Plummer softening consistency, CR3BP validity gating, SpaceGrid potential-relief scope, and numerical limitations of Three-Body Dynamics.',
    canonical: `${SITE_ORIGIN}/science`,
  },
  '/guide': {
    title: 'Simulator User Guide & Controls — Three-Body Dynamics',
    description:
      'How to use Three-Body Dynamics: orbit presets, numerical integrators, Chaos Lab, SpaceGrid potential relief, keyboard shortcuts, and reproducible manifest exports.',
    canonical: `${SITE_ORIGIN}/guide`,
  },
};

export const KNOWLEDGE_ARTICLES = [
  {
    slug: 'three-body-problem',
    path: '/learn/three-body-problem',
    category: 'Foundations',
    title: 'The Three-Body Problem Explained',
    metaTitle: 'What Is the Three-Body Problem? — Three-Body Dynamics',
    metaDescription:
      'Clear undergraduate explanation of the classical Newtonian three-body problem, why no general closed-form solution exists, and how numerical integration explores special orbits.',
    summary:
      'The classical three-body problem asks how three point masses move under mutual Newtonian gravitation given their initial positions and velocities.',
    directAnswer:
      'Unlike the two-body Kepler problem, which yields closed-form conic-section orbits, the general Newtonian three-body problem has no general closed-form solution in elementary functions. Henri Poincaré proved that non-integrable resonances and sensitive dependence on initial conditions make long-term prediction impossible without numerical integration.',
    sections: [
      {
        heading: 'Physical Setup & Degrees of Freedom',
        paragraphs: [
          'In 3D space, three mutually gravitating bodies require 18 phase-space coordinates (9 position components and 9 velocity components). Classical conservation laws—total energy, 3 components of linear momentum, 3 components of angular momentum, and 3 center-of-mass relations—provide 10 integrals of motion, leaving 8 independent degrees of freedom unreduced in general.',
        ],
      },
      {
        heading: 'Why Numerical Integration Is Necessary',
        paragraphs: [
          'Except for special families (such as Euler collinear configurations, Lagrange equilateral triangles, and periodic choreographies like the Chenciner–Montgomery Figure-8), trajectories must be stepped forward numerically at finite timestep Δt.',
          'In Three-Body Dynamics, you can launch presets in 3D, switch integrators live, and inspect whether numerical energy drift remains bounded over time.',
        ],
      },
    ],
    caveat:
      'This simulator models idealized classical Newtonian point masses (optionally softened at short range); it does not solve General Relativity or dissipative tidal physics.',
    references: [
      'H. Poincaré, Les Méthodes Nouvelles de la Mécanique Céleste (1892–1899).',
      'C. D. Murray & S. F. Dermott, Solar System Dynamics, Cambridge University Press (1999).',
    ],
    relatedPaths: ['/learn/equations-of-motion', '/learn/chaos-and-sensitivity', '/app'],
  },
  {
    slug: 'equations-of-motion',
    path: '/learn/equations-of-motion',
    category: 'Mathematics',
    title: 'Newtonian Equations of Motion & Plummer Softening',
    metaTitle: 'Three-Body Equations of Motion & Softening — Three-Body Dynamics',
    metaDescription:
      'Vector equations of motion for Newtonian three-body gravity, pairwise force symmetry, and how Plummer softening ε² modifies short-range interactions.',
    summary:
      'Every body accelerates toward the other two under inverse-square Newtonian gravity, optionally regularized at short range with Plummer softening.',
    directAnswer:
      'For body i with mass mᵢ at position rᵢ, the softened Newtonian acceleration is aᵢ = G Σⱼ≠ᵢ mⱼ (rⱼ − rᵢ) / (|rⱼ − rᵢ|² + ε²)^(3/2). Setting softening length ε = 0 recovers exact point-mass Newtonian gravity.',
    equation: 'aᵢ = G Σⱼ≠ᵢ mⱼ (rⱼ − rᵢ) / (|rⱼ − rᵢ|² + ε²)^(3/2)',
    sections: [
      {
        heading: 'Pairwise Force Symmetry (Newton’s Third Law)',
        paragraphs: [
          'The force exerted by body j on body i is equal and opposite to the force exerted by body i on body j (Fᵢⱼ = −Fⱼᵢ). Computing each unordered pair once guarantees exact internal momentum cancellation up to floating-point rounding.',
        ],
      },
      {
        heading: 'Softening Parameter ε vs Stored ε²',
        paragraphs: [
          'Close encounters cause 1/r² forces to diverge rapidly, demanding tiny timesteps or regularization. Plummer softening replaces r² with r² + ε², bounding the acceleration at zero separation. Three-Body Dynamics stores the squared parameter ε² (softeningSq) explicitly and threads the exact same ε² into force evaluation, gravitational potential energy U = −G Σᵢ<ⱼ mᵢ mⱼ / √(rᵢⱼ² + ε²), and analytical variational Jacobians.',
        ],
      },
    ],
    caveat:
      'Softening alters the physical force law at distances r ≲ ε. Idealized benchmark presets (Figure-8, Lagrange Triangle) run with ε² = 0 so point-mass invariants remain unmodified.',
    references: [
      'S. J. Aarseth, Gravitational N-Body Simulations, Cambridge University Press (2003).',
      'H. Goldstein, C. Poole & J. Safko, Classical Mechanics (3rd ed.), Addison-Wesley (2002).',
    ],
    relatedPaths: ['/learn/numerical-integrators', '/science', '/app'],
  },
  {
    slug: 'chaos-and-sensitivity',
    path: '/learn/chaos-and-sensitivity',
    category: 'Dynamical Systems',
    title: 'Chaos, Sensitivity & Finite-Time Lyapunov Divergence',
    metaTitle: 'Why Is the Three-Body Problem Chaotic? — Three-Body Dynamics',
    metaDescription:
      'Understand deterministic chaos in three-body systems, twin-trajectory perturbations, and the difference between finite-time divergence and a converged Lyapunov exponent.',
    summary:
      'Deterministic equations do not guarantee long-term predictability when nearby phase-space trajectories diverge exponentially.',
    directAnswer:
      'Three-body systems frequently exhibit deterministic chaos: tiny differences δz₀ in initial position or velocity grow roughly as δz(t) ≈ δz₀ exp(λt) during close encounters or resonance crossings, limiting reliable point-wise trajectory prediction beyond the Lyapunov timescale 1/λ.',
    sections: [
      {
        heading: 'Twin-Trajectory Perturbation & Tangent Space',
        paragraphs: [
          'In the Chaos Lab, Three-Body Dynamics evolves a reference system A alongside a perturbed twin B (with periodic Benettin phase-space renormalization) and also supports variational tangent-vector propagation using the analytical Jacobian of the softened gravitational force.',
        ],
      },
      {
        heading: 'Finite-Time Estimate vs Asymptotic Exponent',
        paragraphs: [
          'A true maximum Lyapunov exponent is defined in the infinite-time limit t → ∞. Any browser simulation runs over a finite interval, so reported values represent finite-time Lyapunov estimates (FTLE) whose numerical convergence depends on integration duration, timestep, and perturbation scale.',
        ],
      },
    ],
    caveat:
      'Positional separation alone can saturate or oscillate; phase-space distance √(|Δr|² + (T* |Δv|)²) and variational tangent growth are reported separately and should not be over-interpreted as an infinite-time proof of ergodicity.',
    references: [
      'G. Benettin et al., Lyapunov Characteristic Exponents for smooth dynamical systems, Meccanica 15 (1980).',
      'S. H. Strogatz, Nonlinear Dynamics and Chaos, Westview Press (2015).',
    ],
    relatedPaths: ['/learn/numerical-integrators', '/science', '/app'],
  },
  {
    slug: 'numerical-integrators',
    path: '/learn/numerical-integrators',
    category: 'Numerical Methods',
    title: 'Numerical Integrators: RK4, Velocity Verlet & Yoshida4',
    metaTitle: 'RK4 vs Velocity Verlet & Yoshida4 — Three-Body Dynamics',
    metaDescription:
      'Compare Forward Euler, Velocity Verlet, Classical RK4, Yoshida4 composition, and Adaptive RK4 step-doubling for orbital gravitational simulation.',
    summary:
      'Choosing an integrator balances local accuracy, long-term energy behavior, timestep cost, and close-encounter robustness.',
    directAnswer:
      'Fixed-step symplectic integrators (Velocity Verlet, Yoshida4) conserve a nearby modified Hamiltonian with bounded long-term energy oscillation on smooth orbits, whereas Classical RK4 achieves 4th-order short-term accuracy but exhibits secular energy drift over many orbits.',
    table: {
      headers: ['Method', 'Global Order', 'Symplectic', 'Primary Strength', 'Key Limitation'],
      rows: [
        ['Forward Euler', '1st', 'No', 'Pedagogical baseline', 'Rapid artificial energy growth'],
        ['Velocity Verlet', '2nd', 'Yes', 'Time-reversible, bounded E drift', 'Lower accuracy at large Δt'],
        ['Classical RK4', '4th', 'No', 'High short-term accuracy', 'Secular energy drift over long runs'],
        ['Yoshida4', '4th', 'Yes', '4th-order + symplectic structure', 'Negative intermediate substep during close approaches'],
        ['Adaptive RK4', '4th (embedded)', 'No', 'Adjusts Δt to control local error', 'Step adaptation breaks symplectic phase-space preservation'],
      ],
    },
    sections: [
      {
        heading: 'No Single Method Is Universally Best',
        paragraphs: [
          'For long-duration smooth planetary integrations, symplectic schemes (Verlet, Yoshida4) avoid systematic energy drift. During sharp close encounters, fixed timesteps can under-resolve curvature, making adaptive step-doubling RK4 valuable despite sacrificing symplecticity.',
        ],
      },
    ],
    caveat:
      'Adaptive step-doubling RK4 controls local weighted RMS error via step acceptance/rejection, not global symplectic invariants.',
    references: [
      'H. Yoshida, Construction of higher order symplectic integrators, Physics Letters A 150 (1990).',
      'E. Hairer, C. Lubich & G. Wanner, Geometric Numerical Integration, Springer (2006).',
    ],
    relatedPaths: ['/learn/figure-eight-orbit', '/science', '/app'],
  },
  {
    slug: 'figure-eight-orbit',
    path: '/learn/figure-eight-orbit',
    category: 'Special Solutions',
    title: 'The Chenciner–Montgomery Figure-Eight Orbit',
    metaTitle: 'Figure-Eight Three-Body Orbit — Three-Body Dynamics',
    metaDescription:
      'Explore the equal-mass planar Figure-8 periodic choreography discovered by Moore and proved by Chenciner & Montgomery, plus recurrence verification.',
    summary:
      'Three equal masses chase one another along a single planar figure-eight curve with zero net angular momentum.',
    directAnswer:
      'Discovered numerically by Cris Moore (1993) and proved to exist rigorously by Alain Chenciner and Richard Montgomery (2000), the Figure-8 orbit is a remarkable periodic choreography for three equal masses (m₁ = m₂ = m₃ = 1, G = 1) with period T ≈ 6.3259 dimensionless time units.',
    sections: [
      {
        heading: 'Normalization & Recurrence Verification',
        paragraphs: [
          'In Three-Body Dynamics, the Figure-8 preset uses dimensionless units (G = 1, m = 1, ε² = 0) and is linearly/KAM-stable to small perturbations compared with generic three-body encounters. Visual closure alone does not prove periodicity; the Validation suite checks phase-space recurrence ||Φ_T(z₀) − z₀|| under timestep refinement.',
        ],
      },
    ],
    caveat:
      'Even a KAM-stable periodic orbit accumulates numerical phase error over hundreds of periods if integrated with a large timestep or non-symplectic solver.',
    references: [
      'A. Chenciner & R. Montgomery, A remarkable periodic solution of the three-body problem in the case of equal masses, Annals of Mathematics 152 (2000).',
      'C. Moore, Braids in classical dynamics, Physical Review Letters 70 (1993).',
    ],
    relatedPaths: ['/learn/numerical-integrators', '/learn/lagrange-solutions', '/app'],
  },
  {
    slug: 'lagrange-solutions',
    path: '/learn/lagrange-solutions',
    category: 'Equilibria & CR3BP',
    title: 'Lagrange Points (L1–L5) & Restricted Three-Body Problem',
    metaTitle: 'Lagrange Points & Restricted Three-Body Problem — Three-Body Dynamics',
    metaDescription:
      'How L1–L5 equilibria and the Jacobi constant work in the Circular Restricted Three-Body Problem (CR3BP), and when CR3BP assumptions are valid.',
    summary:
      'In a rotating frame of two circular primaries, five equilibrium points (L1–L5) balance gravitational pull and centrifugal acceleration.',
    directAnswer:
      'In the Circular Restricted Three-Body Problem (CR3BP), two massive primaries orbit their common barycenter on circular paths while a third body of negligible mass moves in their potential. Three collinear points (L1, L2, L3) lie on the primary axis and are linearly unstable; two triangular points (L4, L5) form equilateral triangles and are linearly stable when the mass ratio satisfies the Gascheau criterion μ < (1 − √(23/27))/2 ≈ 0.03852.',
    sections: [
      {
        heading: 'Collinear Root Finding vs Equilateral Geometry',
        paragraphs: [
          'Three-Body Dynamics computes L1, L2, and L3 by solving the rotating-frame collinear quintic equation numerically (bracketed root-finding / Newton refinement), while L4 and L5 use exact equilateral coordinates.',
        ],
      },
      {
        heading: 'Strict CR3BP Validity Gating',
        paragraphs: [
          'The Jacobi constant C_J = 2Ω(x, y, z) − (ẋ² + ẏ² + ż²) is strictly conserved only when the primaries have circular relative motion and the third body has negligible mass. When a general three-mass preset violates those assumptions, the simulator explicitly flags the CR3BP Jacobi estimate as unverified rather than presenting it as an exact invariant.',
        ],
      },
    ],
    caveat:
      'Do not interpret an instantaneous CR3BP Jacobi value from an equal-mass or highly eccentric general three-body run as a conserved integral.',
    references: [
      'V. Szebehely, Theory of Orbits: The Restricted Problem of Three Bodies, Academic Press (1967).',
      'C. D. Murray & S. F. Dermott, Solar System Dynamics, Chapter 3 (1999).',
    ],
    relatedPaths: ['/learn/three-body-problem', '/science', '/app'],
  },
];

export const SCIENCE_PAGE_CONTENT = {
  title: 'Scientific Validation, Diagnostics & Known Limitations',
  summary:
    'Three-Body Dynamics separates verified Newtonian numerical computation from visual aids, documenting invariants, convergence tests, and physical scope transparently.',
  invariants: [
    'Total Mechanical Energy E = T + U (using identical Plummer softening ε² as the force law) and relative drift δE(t) = |E(t) − E(0)| / max(|E(0)|, E_scale).',
    'Linear Momentum P = Σ mᵢ vᵢ and Center-of-Mass R_CM = Σ mᵢ rᵢ / Σ mᵢ.',
    'Total Angular Momentum L = Σ rᵢ × (mᵢ vᵢ).',
  ],
  disclaimers: [
    {
      label: 'Potential Relief (SpaceGrid)',
      text: 'SpaceGrid maps the Newtonian scalar gravitational potential Φ(r) = −G Σ mᵢ / √(rᵢ² + ε²) via a bounded tanh height scale. It is not a numerical solution of Einstein’s field equations or literal spacetime curvature.',
    },
    {
      label: 'Solar System (JPL J2000.0) Preset',
      text: 'Initialized from JPL DE441 Sun–Jupiter–Mars state data at J2000.0, but propagated strictly as an isolated three-body subset without other planets, moons, or relativistic corrections. It is not a full Solar System ephemeris.',
    },
    {
      label: 'Orbital Sonification',
      text: 'Web Audio tones are procedural telemetry sonifications driven by pairwise separation and orbital speed—not measured gravitational-wave signals.',
    },
  ],
};

export const GUIDE_PAGE_CONTENT = {
  title: 'How to Use the Three-Body Dynamics Simulator',
  summary:
    'A practical guide to presets, integrators, visual layers, analysis tools, and reproducible experiment manifests in /app.',
  sections: [
    {
      heading: '1. Orbit Presets & Units',
      items: [
        'Figure-8 Orbit: Equal-mass planar choreography (dimensionless G = 1, ε² = 0).',
        'Lagrange Equilateral: Three bodies at 60° separation in rotating equilibrium.',
        'Sun–Earth–Jupiter (AU/yr): Real astronomical units (M_sun, AU, yr) isolated in src/physics/units.js.',
        'Solar System (JPL J2000.0): Three-body subset initialized from DE441 J2000.0 state vectors.',
        'Restricted Three-Body / Chaos / Hierarchical Triple: Explore CR3BP Jacobi surfaces and chaotic scattering.',
      ],
    },
    {
      heading: '2. Physics Engine & Analysis Panels',
      items: [
        'Switch between RK4, Velocity Verlet, Yoshida4, Euler, and Adaptive RK4 without reloading.',
        'Open the Analysis Drawer (key A) for Energy/Momentum drift plots, Phase Space (x, vₓ), Poincaré sections, and Integrator Comparison.',
        'Use Chaos Lab to launch a twin perturbed trajectory and inspect finite-time Lyapunov divergence.',
        'Export CSV telemetry or versioned JSON experiment manifests to reproduce runs later.',
      ],
    },
    {
      heading: '3. Keyboard Shortcuts',
      items: [
        'Space: Play / Pause simulation',
        'T: Toggle 3D trajectory trails',
        'V: Toggle velocity vectors',
        'L: Toggle Lagrange equilibrium markers (L1–L5)',
        'M: Toggle procedural audio sonification',
        'A: Toggle Analysis telemetry drawer',
        '?: Show keyboard shortcut help overlay',
      ],
    },
  ],
};

export function getRouteMetadata(pathname) {
  const cleanPath = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  if (STATIC_ROUTE_META[cleanPath]) {
    return STATIC_ROUTE_META[cleanPath];
  }
  const article = KNOWLEDGE_ARTICLES.find((a) => a.path === cleanPath);
  if (article) {
    return {
      title: article.metaTitle,
      description: article.metaDescription,
      canonical: `${SITE_ORIGIN}${article.path}`,
    };
  }
  return STATIC_ROUTE_META['/'];
}
