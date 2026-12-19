"""Generate publication-quality figures for the Three-Body Dynamics monograph & 10-page paper.
All numerical plots are computed directly from Newtonian ODEs or read verbatim from repo JSON artifacts.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[3]
FIG_DIR = REPO_ROOT / "publication" / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)

# Clean academic styling (colorblind-aware Okabe-Ito inspired palette)
plt.rcParams.update({
    "font.family": "serif",
    "font.size": 9.5,
    "axes.titlesize": 11,
    "axes.titleweight": "bold",
    "axes.labelsize": 10,
    "legend.fontsize": 8.5,
    "xtick.labelsize": 8.5,
    "ytick.labelsize": 8.5,
    "axes.grid": True,
    "grid.alpha": 0.25,
    "grid.linestyle": "--",
    "figure.dpi": 300,
    "savefig.bbox": "tight",
    "savefig.pad_inches": 0.12,
})

C_BLUE = "#0072B2"
C_ORANGE = "#D55E00"
C_GREEN = "#009E73"
C_PURPLE = "#CC79A7"
C_SKY = "#56B4E9"
C_GOLD = "#E69F00"
C_DARK = "#222222"
C_GRAY = "#666666"


# --- Core Newtonian helpers (matching src/physics/gravity.js & conservation.js) ---
def compute_acc(pos: np.ndarray, masses: np.ndarray, G: float = 1.0, eps2: float = 0.0) -> np.ndarray:
    n = len(masses)
    acc = np.zeros_like(pos)
    for i in range(n):
        for j in range(n):
            if i == j:
                continue
            diff = pos[j] - pos[i]
            r2 = float(np.dot(diff, diff)) + eps2
            inv_r3 = r2 ** (-1.5)
            acc[i] += G * masses[j] * inv_r3 * diff
    return acc


def compute_energy(pos: np.ndarray, vel: np.ndarray, masses: np.ndarray, G: float = 1.0, eps2: float = 0.0) -> float:
    ke = 0.5 * sum(masses[i] * float(np.dot(vel[i], vel[i])) for i in range(len(masses)))
    pe = 0.0
    for i in range(len(masses)):
        for j in range(i + 1, len(masses)):
            r = np.sqrt(float(np.dot(pos[j] - pos[i], pos[j] - pos[i])) + eps2)
            pe -= G * masses[i] * masses[j] / r
    return ke + pe


def step_euler(pos, vel, masses, dt, G=1.0, eps2=0.0):
    a = compute_acc(pos, masses, G, eps2)
    return pos + vel * dt, vel + a * dt


def step_verlet(pos, vel, masses, dt, G=1.0, eps2=0.0):
    a0 = compute_acc(pos, masses, G, eps2)
    p1 = pos + vel * dt + 0.5 * a0 * dt * dt
    a1 = compute_acc(p1, masses, G, eps2)
    v1 = vel + 0.5 * (a0 + a1) * dt
    return p1, v1


def step_rk4(pos, vel, masses, dt, G=1.0, eps2=0.0):
    k1r, k1v = vel, compute_acc(pos, masses, G, eps2)
    k2r, k2v = vel + 0.5 * dt * k1v, compute_acc(pos + 0.5 * dt * k1r, masses, G, eps2)
    k3r, k3v = vel + 0.5 * dt * k2v, compute_acc(pos + 0.5 * dt * k2r, masses, G, eps2)
    k4r, k4v = vel + dt * k3v, compute_acc(pos + dt * k3r, masses, G, eps2)
    return (
        pos + (dt / 6.0) * (k1r + 2 * k2r + 2 * k3r + k4r),
        vel + (dt / 6.0) * (k1v + 2 * k2v + 2 * k3v + k4v),
    )


_CBRT2 = 2.0 ** (1.0 / 3.0)
_W1 = 1.0 / (2.0 - _CBRT2)
_W0 = -_CBRT2 * _W1
_C = [_W1 / 2.0, (_W0 + _W1) / 2.0, (_W0 + _W1) / 2.0, _W1 / 2.0]
_D = [_W1, _W0, _W1]


def step_yoshida4(pos, vel, masses, dt, G=1.0, eps2=0.0):
    p, v = pos.copy(), vel.copy()
    p = p + _C[0] * dt * v
    v = v + _D[0] * dt * compute_acc(p, masses, G, eps2)
    p = p + _C[1] * dt * v
    v = v + _D[1] * dt * compute_acc(p, masses, G, eps2)
    p = p + _C[2] * dt * v
    v = v + _D[2] * dt * compute_acc(p, masses, G, eps2)
    p = p + _C[3] * dt * v
    return p, v


def fig01_plummer_softening():
    r = np.linspace(0.02, 2.0, 500)
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(8.2, 3.3))

    for eps, col, ls in [(0.0, C_DARK, "-"), (0.05, C_BLUE, "--"), (0.15, C_ORANGE, "-."), (0.30, C_GREEN, ":")]:
        f = r / (r**2 + eps**2) ** 1.5
        phi = -1.0 / np.sqrt(r**2 + eps**2)
        lbl = r"$\epsilon = 0$ (exact)" if eps == 0 else rf"$\epsilon = {eps:.2f}$ ($\epsilon^2 = {eps**2:.4f}$)"
        ax1.plot(r, f, color=col, linestyle=ls, linewidth=1.6, label=lbl)
        ax2.plot(r, phi, color=col, linestyle=ls, linewidth=1.6, label=lbl)

    ax1.set_yscale("log")
    ax1.set_xlabel(r"Pair separation $r$ (dimensionless)")
    ax1.set_ylabel(r"Force magnitude $|a|/(Gm_j)$")
    ax1.set_title("(a) Force Magnitude vs. Separation")
    ax1.legend(loc="upper right")

    ax2.set_ylim(-15, 0.5)
    ax2.set_xlabel(r"Pair separation $r$ (dimensionless)")
    ax2.set_ylabel(r"Potential $\Phi(r)/(Gm_j)$")
    ax2.set_title("(b) Plummer Potential Profile")
    ax2.legend(loc="lower right")

    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig01_plummer_softening.png")
    plt.close(fig)


def fig02_figure_eight():
    # Chenciner-Montgomery (2000) initial conditions (G=1, m1=m2=m3=1, T~6.3259)
    pos = np.array([
        [0.97000436, -0.24308753, 0.0],
        [-0.97000436, 0.24308753, 0.0],
        [0.0, 0.0, 0.0],
    ])
    v3 = np.array([-0.93240737, -0.86473146, 0.0])
    vel = np.array([-0.5 * v3, -0.5 * v3, v3])
    masses = np.array([1.0, 1.0, 1.0])
    dt = 0.005
    steps = int(6.3259 / dt)
    traj = np.zeros((steps + 1, 3, 2))
    traj[0] = pos[:, :2]
    e0 = compute_energy(pos, vel, masses)
    de = np.zeros(steps + 1)
    p, v = pos.copy(), vel.copy()
    for k in range(1, steps + 1):
        p, v = step_yoshida4(p, v, masses, dt)
        traj[k] = p[:, :2]
        de[k] = abs(compute_energy(p, v, masses) - e0) / abs(e0)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(8.2, 3.3), gridspec_kw={"width_ratios": [1.35, 1]})
    for idx, (col, lbl) in enumerate([(C_BLUE, "Body 1"), (C_ORANGE, "Body 2"), (C_GREEN, "Body 3")]):
        ax1.plot(traj[:, idx, 0], traj[:, idx, 1], color=col, linewidth=1.3, alpha=0.85, label=lbl)
        ax1.scatter([pos[idx, 0]], [pos[idx, 1]], color=col, s=38, zorder=5, edgecolor="white", linewidth=0.6)
    ax1.set_aspect("equal", "box")
    ax1.set_xlabel(r"$x$ (dimensionless)")
    ax1.set_ylabel(r"$y$ (dimensionless)")
    ax1.set_title(r"Figure-Eight Choreography ($T \approx 6.3259$)")
    ax1.legend(loc="upper left")

    t = np.arange(steps + 1) * dt
    ax2.semilogy(t, np.maximum(de, 1e-16), color=C_BLUE, linewidth=1.0)
    ax2.set_xlabel(r"Simulation time $t$")
    ax2.set_ylabel(r"$|E(t)-E(0)|/|E(0)|$")
    ax2.set_title(r"Yoshida4 Energy Error ($\Delta t = 0.005$)")
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig02_figure_eight.png")
    plt.close(fig)


def fig03_convergence_and_energy():
    # Two-body circular Kepler orbit (m1=m2=0.5? Use m1=1, m2=1, r=1 => reduced mass mu=0.5, omega=sqrt(2))
    # Easier: G=1, m1=0.5, m2=0.5, separation d=1, omega=1 => period T = 2*pi
    pos0 = np.array([[-0.5, 0.0, 0.0], [0.5, 0.0, 0.0]])
    vel0 = np.array([[0.0, -0.5, 0.0], [0.0, 0.5, 0.0]])
    masses = np.array([0.5, 0.5])
    T_final = 0.8
    dts = np.array([0.08, 0.04, 0.02, 0.01])

    def exact_pos(t):
        ang = t
        return np.array([[-0.5 * np.cos(ang), -0.5 * np.sin(ang), 0.0],
                         [0.5 * np.cos(ang), 0.5 * np.sin(ang), 0.0]])

    methods = [
        ("Forward Euler (p~1)", step_euler, C_ORANGE, "o", "-."),
        ("Velocity Verlet (p~2)", step_verlet, C_GREEN, "s", "--"),
        ("Classical RK4 (p~4)", step_rk4, C_BLUE, "^", "-"),
        ("Yoshida4 (p~4)", step_yoshida4, C_PURPLE, "D", ":"),
    ]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(8.4, 3.45))

    for name, fn, col, mk, ls in methods:
        errs = []
        for dt in dts:
            n = int(round(T_final / dt))
            p, v = pos0.copy(), vel0.copy()
            for _ in range(n):
                p, v = fn(p, v, masses, dt)
            errs.append(float(np.linalg.norm(p - exact_pos(n * dt))))
        slope = np.polyfit(np.log2(dts), np.log2(errs), 1)[0]
        ax1.loglog(dts, errs, color=col, marker=mk, linestyle=ls, linewidth=1.4, markersize=5,
                   label=f"{name.split(' (')[0]} ($p={slope:.2f}$)")

    ax1.set_xlabel(r"Timestep $\Delta t$ (dimensionless)")
    ax1.set_ylabel(r"Final position error $\|r(T) - r_{\mathrm{exact}}(T)\|_2$")
    ax1.set_title("(a) Kepler Convergence Study ($T=0.8$)")
    ax1.legend(loc="lower right", fontsize=7.6)

    # Panel (b): Long-term relative energy error over ~10 orbits (T=60, dt=0.05)
    dt_long = 0.05
    steps_long = int(60.0 / dt_long)
    t_arr = np.arange(steps_long + 1) * dt_long
    e0 = compute_energy(pos0, vel0, masses)
    for name, fn, col, mk, ls in methods:
        p, v = pos0.copy(), vel0.copy()
        rel_e = np.zeros(steps_long + 1)
        for k in range(1, steps_long + 1):
            p, v = fn(p, v, masses, dt_long)
            rel_e[k] = abs(compute_energy(p, v, masses) - e0) / abs(e0)
        # Skip initial 0 for log plot
        ax2.semilogy(t_arr[1::4], np.maximum(rel_e[1::4], 1e-16), color=col, linestyle=ls,
                     linewidth=1.1, label=name.split(" (")[0])

    ax2.set_xlabel(r"Simulation time $t$ ($\approx 9.5$ orbits)")
    ax2.set_ylabel(r"Relative energy error $\delta E(t)$")
    ax2.set_title(r"(b) Energy Drift ($\Delta t = 0.05$)")
    ax2.set_ylim(1e-12, 1e1)
    ax2.legend(loc="lower right", fontsize=7.6)

    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig03_convergence_and_energy.png")
    plt.close(fig)


def fig04_cr3bp_potential():
    mu = 0.2
    x = np.linspace(-1.6, 1.6, 300)
    y = np.linspace(-1.5, 1.5, 300)
    X, Y = np.meshgrid(x, y)
    r1 = np.sqrt((X + mu) ** 2 + Y ** 2 + 1e-4)
    r2 = np.sqrt((X - (1.0 - mu)) ** 2 + Y ** 2 + 1e-4)
    omega = 0.5 * (X ** 2 + Y ** 2) + (1.0 - mu) / r1 + mu / r2
    omega_clip = np.clip(omega, 1.4, 3.2)

    fig, ax = plt.subplots(figsize=(5.4, 4.4))
    levels = np.linspace(1.45, 2.8, 22)
    cs = ax.contourf(X, Y, omega_clip, levels=levels, cmap="viridis", alpha=0.88)
    ax.contour(X, Y, omega_clip, levels=levels[::3], colors="white", linewidths=0.4, alpha=0.45)
    cbar = fig.colorbar(cs, ax=ax, shrink=0.86)
    cbar.set_label(r"Effective potential $\Omega(x, y)$ (clipped at 3.2)")

    # Primaries
    ax.scatter([-mu], [0], s=140, color=C_GOLD, edgecolor="black", zorder=6, label=r"$m_1 = 1-\mu$")
    ax.scatter([1 - mu], [0], s=70, color=C_SKY, edgecolor="black", zorder=6, label=r"$m_2 = \mu$")

    # L4 and L5 exact
    l4 = (0.5 - mu, np.sqrt(3) / 2.0)
    l5 = (0.5 - mu, -np.sqrt(3) / 2.0)
    ax.scatter([l4[0], l5[0]], [l4[1], l5[1]], marker="^", s=55, color=C_ORANGE, edgecolor="white", zorder=7, label=r"$L_4, L_5$ (exact)")

    # Approximate L1, L2, L3 via 1D Newton on dOmega/dx = 0
    def find_collinear(x0):
        xx = x0
        for _ in range(30):
            d1, d2 = xx + mu, xx - (1 - mu)
            f = xx - (1 - mu) * np.sign(d1) / (d1 ** 2) - mu * np.sign(d2) / (d2 ** 2)
            fp = 1 + 2 * (1 - mu) / (abs(d1) ** 3) + 2 * mu / (abs(d2) ** 3)
            xx -= f / fp
        return xx

    l1, l2, l3 = find_collinear(0.45), find_collinear(1.25), find_collinear(-1.05)
    ax.scatter([l1, l2, l3], [0, 0, 0], marker="x", s=60, color="white", linewidths=1.8, zorder=7, label=r"$L_1, L_2, L_3$ (collinear)")
    for lbl, lx, ly, dy in [("L1", l1, 0, 0.08), ("L2", l2, 0, 0.08), ("L3", l3, 0, 0.08), ("L4", l4[0], l4[1], 0.08), ("L5", l5[0], l5[1], -0.14)]:
        ax.text(lx, ly + dy, lbl, color="white", fontsize=8.5, fontweight="bold", ha="center", zorder=8)

    ax.set_aspect("equal", "box")
    ax.set_xlabel(r"Rotating frame $x$ (normalized)")
    ax.set_ylabel(r"Rotating frame $y$ (normalized)")
    ax.set_title(r"CR3BP Effective Potential & Lagrange Points ($\mu = 0.20$)")
    ax.legend(loc="lower left", fontsize=7.5, framealpha=0.85)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig04_cr3bp_potential.png")
    plt.close(fig)


def fig05_ml_baselines():
    json_path = REPO_ROOT / "docs" / "benchmarks" / "phase2-neural-baseline.json"
    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    models = ["classical-rk4-ref", "constant-velocity-v1", "persistence-v1", "windowed-seq-mlp-v1", "ridge-transition-v1"]
    short_labels = ["RK4 Ref\n(physics)", "Const. Vel.\n(kinematic)", "Persistence\n(identity)", "Windowed MLP\n(3,442 p.)", "Ridge Linear\n(360 p.)"]
    m_map = {m["id"]: m["metrics"] for m in data["models"]}

    test_rmse = [m_map[k]["test"]["positionRmse"] for k in models]
    ood_rmse = [m_map[k]["ood"]["positionRmse"] for k in models]

    x = np.arange(len(models))
    w = 0.36
    fig, ax = plt.subplots(figsize=(7.6, 3.6))
    b1 = ax.bar(x - w / 2, test_rmse, width=w, color=C_BLUE, label="Held-out Test (central_configuration)")
    b2 = ax.bar(x + w / 2, ood_rmse, width=w, color=C_ORANGE, label="OOD (chaotic_scattering)")

    ax.set_yscale("log")
    ax.set_xticks(x)
    ax.set_xticklabels(short_labels)
    ax.set_ylabel("Nondimensional Position RMSE (log scale)")
    ax.set_title("Phase 2 ML Baselines vs. Physics Reference (tbd-sample-reference-v1)")
    ax.legend(loc="upper left")
    ax.set_ylim(1e-12, 1e1)

    for bars in (b1, b2):
        for bar in bars:
            val = bar.get_height()
            ax.text(bar.get_x() + bar.get_width() / 2, val * 1.4, f"{val:.1e}",
                    ha="center", va="bottom", fontsize=6.5, rotation=45)

    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig05_ml_baselines.png")
    plt.close(fig)


def fig06_quantum_qaoa():
    # Exact verified values from docs/NEURAL_QUANTUM_RELEASE_REPORT.md §4.2
    labels = ["2-Qubit (4 states)\nBest: '10'", "3-Qubit (8 states)\nBest: '101'"]
    opt_prob = [0.445, 0.086]
    uniform = [1.0 / 4.0, 1.0 / 8.0]
    evals_cl = [4, 8]
    evals_q = [25, 25]

    x = np.arange(len(labels))
    w = 0.34
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(7.6, 3.2))
    ax1.bar(x - w / 2, uniform, width=w, color=C_GRAY, label="Uniform Random ($1/2^n$)")
    ax1.bar(x + w / 2, opt_prob, width=w, color=C_SKY, label="QAOA-Inspired Sim (layers=1)")
    ax1.set_xticks(x)
    ax1.set_xticklabels(labels)
    ax1.set_ylabel("Optimal State Probability")
    ax1.set_ylim(0, 0.58)
    ax1.set_title("(a) Sampled Optimal Probability")
    ax1.legend(loc="upper right", fontsize=7.8)

    ax2.bar(x - w / 2, evals_cl, width=w, color=C_GREEN, label="Classical Exhaustive (exact)")
    ax2.bar(x + w / 2, evals_q, width=w, color=C_ORANGE, label="Quantum Sim Grid Evaluations")
    ax2.set_xticks(x)
    ax2.set_xticklabels(labels)
    ax2.set_ylabel("Objective Evaluations (lower is fewer)")
    ax2.set_ylim(0, 32)
    ax2.set_title("(b) Evaluations (No Quantum Advantage)")
    ax2.legend(loc="upper left", fontsize=7.8)

    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig06_quantum_qaoa.png")
    plt.close(fig)


def fig07_bundle_and_jarvis():
    # Verified metrics from docs/OPTIMIZATION_BASELINE_XIX.json & docs/JARVIS_VOICE_BENCHMARK_RESULTS.md
    cats = ["Entry / index.js\n(gzip)", "Lazy ChatPanel.js\n(raw)", "Lazy ChatPanel.js\n(gzip)"]
    before = [17.80, 465.42, 137.26]
    after = [17.79, 424.62, 123.14]

    x = np.arange(len(cats))
    w = 0.34
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(8.0, 3.2))
    ax1.bar(x - w / 2, before, width=w, color=C_GRAY, label="Phase 0 Baseline (c6f8b6a)")
    ax1.bar(x + w / 2, after, width=w, color=C_BLUE, label="Post-MP XIX (1a7caff)")
    ax1.set_xticks(x)
    ax1.set_xticklabels(cats)
    ax1.set_ylabel("Bundle Size (kB)")
    ax1.set_title("(a) Production Bundle Optimization")
    ax1.legend(loc="upper right", fontsize=7.6)
    for i, (bv, av) in enumerate(zip(before, after)):
        ax1.text(i + w / 2, av + 8, f"{av:.1f}", ha="center", fontsize=7.5, color=C_BLUE, fontweight="bold")

    # Panel (b): Synthetic fast-path dispatch & build time
    m_labels = ["Fast-Path Dispatch\n(ms/cmd, 600 calls)", "Vite Prod Build\n(seconds)"]
    ax2_r = ax2.twinx()
    b_disp = ax2.bar([0 - 0.17, 0 + 0.17], [0.3244, 0.2771], width=0.30, color=[C_GRAY, C_GREEN])
    b_bld = ax2_r.bar([1 - 0.17, 1 + 0.17], [25.98, 15.44], width=0.30, color=[C_GRAY, C_GREEN])
    ax2.set_xticks([0, 1])
    ax2.set_xticklabels(m_labels)
    ax2.set_ylabel("Dispatch Latency (ms/cmd)", color=C_GREEN)
    ax2_r.set_ylabel("Build Time (s)", color=C_DARK)
    ax2.set_ylim(0, 0.45)
    ax2_r.set_ylim(0, 34)
    ax2.set_title("(b) Synthetic Dispatch & Build Time")
    ax2.text(0 - 0.17, 0.335, "0.324", ha="center", fontsize=7)
    ax2.text(0 + 0.17, 0.288, "0.277", ha="center", fontsize=7, fontweight="bold", color=C_GREEN)
    ax2_r.text(1 - 0.17, 26.5, "25.98s", ha="center", fontsize=7)
    ax2_r.text(1 + 0.17, 16.0, "15.44s", ha="center", fontsize=7, fontweight="bold", color=C_GREEN)
    ax2.grid(False)

    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig07_bundle_and_jarvis.png")
    plt.close(fig)


def fig08_architecture_diagram():
    fig, ax = plt.subplots(figsize=(8.4, 3.8))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 4.6)
    ax.axis("off")

    def box(x, y, w, h, title, body, fc, ec):
        p = mpatches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.06,rounding_size=0.12",
                                    facecolor=fc, edgecolor=ec, linewidth=1.3)
        ax.add_patch(p)
        ax.text(x + w / 2, y + h - 0.26, title, ha="center", va="center", fontsize=8.3, fontweight="bold", color=C_DARK)
        ax.text(x + w / 2, y + h / 2 - 0.14, body, ha="center", va="center", fontsize=7.0, color="#333333")

    def arrow(x1, y1, x2, y2):
        ax.annotate("", xy=(x2, y2), xytext=(x1, y1),
                    arrowprops=dict(arrowstyle="->", color=C_DARK, lw=1.2))

    box(0.25, 2.75, 2.1, 1.45, "Public SEO Routes", "/  (LandingPage)\n/learn, /science, /guide\nZero Three.js / KaTeX\nindex.js: 57.69 kB", "#EBF4FA", C_BLUE)
    box(2.75, 2.75, 2.35, 1.45, "Lazy /app Workspace", "App.jsx + Three.js 3D\nSpaceGrid (scalar relief)\nAnalysis & Validation Lab\nTBD-OS Panels", "#E8F6F3", C_GREEN)
    box(5.5, 2.75, 2.15, 1.45, "Physics Web Worker", "gravity.js, integrators.js\nconservation.js, units.js\njacobi.js, variational.js\npoincare.js, chaos.js", "#FEF5E7", C_ORANGE)
    box(8.0, 2.75, 1.75, 1.45, "Data & Export", "Experiment Schema\nv1.0.0 + SHA-256\ndatasetWorker.js\nJSON / CSV / MD", "#F4ECF7", C_PURPLE)

    box(0.25, 0.55, 2.45, 1.45, "Project JARVIS Voice", "Browser STT (cloud note)\nvoiceEpoch Turn Guard\nKokoro-82M TTS Worker\n(WASM policy review)", "#EBF5FB", C_SKY)
    box(3.1, 0.55, 2.55, 1.45, "Governed Tool Runtime", "Deterministic-first Planner\n70 Allowlisted Tools\n6 Workflows + Confirmation\nPostcondition verify()", "#FDF2E9", C_GOLD)
    box(6.05, 0.55, 2.0, 1.45, "Research Modules", "chaos-lab (FTLE)\nadaptive-assist (heur.)\nquantum-lab (1-4 q.)\nLazy on-demand chunks", "#F4ECF7", C_PURPLE)
    box(8.4, 0.55, 1.35, 1.45, "Groq API Proxy", "api/chat.js\nServer-side key\nNo client leak", "#FDEDEC", C_ORANGE)

    arrow(2.38, 3.47, 2.72, 3.47)
    arrow(5.13, 3.47, 5.47, 3.47)
    arrow(7.68, 3.47, 7.97, 3.47)
    arrow(2.73, 1.27, 3.07, 1.27)
    arrow(5.68, 1.27, 6.02, 1.27)
    arrow(4.35, 2.03, 4.35, 2.72)
    arrow(5.05, 2.03, 6.1, 2.72)
    arrow(8.4, 1.27, 8.08, 1.27)
    ax.plot([5.65, 8.4], [0.22, 0.22], color=C_GRAY, lw=0.9, ls="--")
    ax.text(7.02, 0.31, "LLM fallback only (never bypasses tool policy)", ha="center", fontsize=6.5, color=C_GRAY)
    ax.text(5.0, 4.42, "Three-Body Dynamics — System Architecture & Governance Boundaries (Commit 1a7caff)",
            ha="center", fontsize=10.5, fontweight="bold", color=C_DARK)

    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig08_architecture_diagram.png")
    plt.close(fig)


def fig09_work_precision():
    """Log-log work-precision diagram: global position error vs. RHS force evaluations on 1 Kepler orbit."""
    pos0 = np.array([[-0.5, 0.0, 0.0], [0.5, 0.0, 0.0]])
    vel0 = np.array([[0.0, -0.5, 0.0], [0.0, 0.5, 0.0]])
    masses = np.array([0.5, 0.5])
    T_final = 2.0 * np.pi

    def exact_pos(t):
        return np.array([[-0.5 * np.cos(t), -0.5 * np.sin(t), 0.0],
                         [0.5 * np.cos(t), 0.5 * np.sin(t), 0.0]])

    # (label, fn, effective_evals_per_step, step_counts, color, marker, ls)
    methods = [
        ("Forward Euler (1 RHS/step)", step_euler, 1, [80, 160, 320, 640, 1280], C_ORANGE, "o", "-."),
        ("Velocity Verlet (1 FSAL RHS/step)", step_verlet, 1, [40, 80, 160, 320, 640], C_GREEN, "s", "--"),
        ("Classical RK4 (4 RHS/step)", step_rk4, 4, [20, 40, 80, 160, 320], C_BLUE, "^", "-"),
        ("Yoshida4 (3 FSAL RHS/step)", step_yoshida4, 3, [20, 40, 80, 160, 320], C_PURPLE, "D", ":"),
    ]

    fig, ax = plt.subplots(figsize=(6.8, 3.55))
    for label, fn, evals_per, n_list, col, mk, ls in methods:
        cost_vals, err_vals = [], []
        for n in n_list:
            dt = T_final / n
            p, v = pos0.copy(), vel0.copy()
            for _ in range(n):
                p, v = fn(p, v, masses, dt)
            cost_vals.append(n * evals_per)
            err_vals.append(max(float(np.linalg.norm(p - exact_pos(T_final))), 1e-16))
        ax.loglog(cost_vals, err_vals, color=col, marker=mk, linestyle=ls, linewidth=1.5, markersize=5.2, label=label)

    ax.set_xlabel("Effective RHS Force Evaluations (1 full orbit, $T = 2\\pi$)")
    ax.set_ylabel(r"Final Position Error $\|r(T) - r_{\mathrm{exact}}(T)\|_2$")
    ax.set_title("Work–Precision Diagram (Circular Two-Body Kepler Problem)")
    ax.legend(loc="lower left", fontsize=7.9)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig09_work_precision.png")
    plt.close(fig)


def fig10_chaos_divergence():
    """Unrenormalized twin-trajectory divergence log10(d(t)/d0): Figure-8 vs. perturbed equal-mass triple."""
    d0 = 1e-8
    dt = 0.005
    T_max = 10.0
    steps = int(T_max / dt)
    t = np.arange(steps + 1) * dt
    masses = np.array([1.0, 1.0, 1.0])

    # Case A: Figure-Eight choreography
    p8 = np.array([[0.97000436, -0.24308753, 0.0], [-0.97000436, 0.24308753, 0.0], [0.0, 0.0, 0.0]])
    v3 = np.array([-0.93240737, -0.86473146, 0.0])
    v8 = np.array([-0.5 * v3, -0.5 * v3, v3])

    # Case B: Perturbed Pythagorean-like / non-periodic equal-mass configuration (softened slightly eps2=1e-4)
    pc = np.array([[1.0, 0.0, 0.0], [-0.5, 0.85, 0.0], [-0.5, -0.85, 0.0]])
    vc = np.array([[0.0, 0.35, 0.0], [-0.28, -0.18, 0.0], [0.28, -0.17, 0.0]])

    def run_twin(p0, v0, eps2):
        pa, va = p0.copy(), v0.copy()
        pb, vb = p0.copy(), v0.copy()
        pb[0, 0] += d0
        sep = np.zeros(steps + 1)
        sep[0] = d0
        for k in range(1, steps + 1):
            pa, va = step_yoshida4(pa, va, masses, dt, eps2=eps2)
            pb, vb = step_yoshida4(pb, vb, masses, dt, eps2=eps2)
            dr2 = float(np.sum((pb - pa) ** 2))
            dv2 = float(np.sum((vb - va) ** 2))
            sep[k] = np.sqrt(dr2 + dv2)  # T* ~ 1 dimensionless
        return sep

    sep8 = run_twin(p8, v8, eps2=0.0)
    sepc = run_twin(pc, vc, eps2=1e-4)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(8.2, 3.3))
    ax1.plot(t, np.log10(np.maximum(sep8 / d0, 1e-12)), color=C_BLUE, linewidth=1.35, label="Figure-Eight ($\\varepsilon^2 = 0$)")
    ax1.plot(t, np.log10(np.maximum(sepc / d0, 1e-12)), color=C_ORANGE, linewidth=1.35, label="Perturbed Triple ($\\varepsilon^2 = 10^{-4}$)")
    ax1.set_xlabel(r"Simulation time $t$ (dimensionless)")
    ax1.set_ylabel(r"$\log_{10}(d(t) / d_0)$")
    ax1.set_title(r"(a) Twin-Trajectory Divergence ($d_0 = 10^{-8}$)")
    ax1.legend(loc="upper left", fontsize=7.8)

    # Panel (b): Naive instantaneous divergence indicator ln(d/d0)/t (illustrates why Benettin renormalization is required)
    mask = t > 0.25
    ax2.plot(t[mask], np.log(np.maximum(sep8[mask] / d0, 1e-12)) / t[mask], color=C_BLUE, linewidth=1.25, label="Figure-Eight")
    ax2.plot(t[mask], np.log(np.maximum(sepc[mask] / d0, 1e-12)) / t[mask], color=C_ORANGE, linewidth=1.25, label="Perturbed Triple")
    ax2.axhline(0.0, color=C_GRAY, lw=0.8, ls="--")
    ax2.set_xlabel(r"Simulation time $t$ (dimensionless)")
    ax2.set_ylabel(r"Unrenormalized $\frac{1}{t}\ln(d(t)/d_0)$")
    ax2.set_title("(b) Finite-Time Growth Rate (Not Asymptotic MLE)")
    ax2.legend(loc="upper right", fontsize=7.8)

    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig10_chaos_divergence.png")
    plt.close(fig)


def main():
    fig01_plummer_softening()
    fig02_figure_eight()
    fig03_convergence_and_energy()
    fig04_cr3bp_potential()
    fig05_ml_baselines()
    fig06_quantum_qaoa()
    fig07_bundle_and_jarvis()
    fig08_architecture_diagram()
    fig09_work_precision()
    fig10_chaos_divergence()
    print(f"Generated 10 figures in {FIG_DIR}")


if __name__ == "__main__":
    main()
