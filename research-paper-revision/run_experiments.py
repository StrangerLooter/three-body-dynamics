"""Master Prompt XXII — Independent Scientific Verification & Cross-Validation Suite.
Runs reproducible numerical experiments using NumPy + SciPy solve_ivp (DOP853) as an
independent reference solver, saves machine-readable JSON results + SHA-256 manifest,
and generates publication-quality figures directly from the computed data.
"""
from __future__ import annotations

import hashlib
import json
import math
import platform
import sys
import time
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import scipy
from scipy.integrate import solve_ivp

ROOT = Path(__file__).resolve().parents[1]
REV_DIR = ROOT / "research-paper-revision"
RES_DIR = REV_DIR / "EXPERIMENT_RESULTS"
FIG_DIR = REV_DIR / "FIGURES"
RES_DIR.mkdir(parents=True, exist_ok=True)
FIG_DIR.mkdir(parents=True, exist_ok=True)

plt.rcParams.update({
    "font.family": "serif",
    "font.size": 9.2,
    "axes.titlesize": 10.5,
    "axes.titleweight": "bold",
    "axes.labelsize": 9.6,
    "legend.fontsize": 8.0,
    "axes.grid": True,
    "grid.alpha": 0.25,
    "grid.linestyle": "--",
    "figure.dpi": 300,
    "savefig.bbox": "tight",
    "savefig.pad_inches": 0.10,
})

C_BLUE, C_ORANGE, C_GREEN, C_PURPLE, C_GRAY = "#0072B2", "#D55E00", "#009E73", "#CC79A7", "#666666"


# --- Core Newtonian equations (matching src/physics/gravity.js & conservation.js) ---
def compute_acc(pos: np.ndarray, masses: np.ndarray, G: float = 1.0, eps2: float = 0.0) -> np.ndarray:
    n = len(masses)
    acc = np.zeros_like(pos, dtype=np.float64)
    for i in range(n):
        for j in range(n):
            if i == j:
                continue
            d = pos[j] - pos[i]
            r2 = float(np.dot(d, d)) + eps2
            acc[i] += G * masses[j] * (r2 ** -1.5) * d
    return acc


def compute_energy(pos: np.ndarray, vel: np.ndarray, masses: np.ndarray, G: float = 1.0, eps2: float = 0.0) -> float:
    ke = 0.5 * sum(float(masses[i]) * float(np.dot(vel[i], vel[i])) for i in range(len(masses)))
    pe = 0.0
    for i in range(len(masses)):
        for j in range(i + 1, len(masses)):
            r = math.sqrt(float(np.dot(pos[j] - pos[i], pos[j] - pos[i])) + eps2)
            pe -= G * float(masses[i]) * float(masses[j]) / r
    return ke + pe


def compute_momentum(vel: np.ndarray, masses: np.ndarray) -> np.ndarray:
    return np.sum(masses[:, None] * vel, axis=0)


def compute_ang_mom(pos: np.ndarray, vel: np.ndarray, masses: np.ndarray) -> np.ndarray:
    return np.sum(np.cross(pos, masses[:, None] * vel), axis=0)


def step_euler(pos, vel, masses, dt, G=1.0, eps2=0.0):
    a = compute_acc(pos, masses, G, eps2)
    return pos + vel * dt, vel + a * dt


def step_verlet(pos, vel, masses, dt, G=1.0, eps2=0.0):
    a0 = compute_acc(pos, masses, G, eps2)
    p1 = pos + vel * dt + 0.5 * a0 * dt * dt
    a1 = compute_acc(p1, masses, G, eps2)
    return p1, vel + 0.5 * (a0 + a1) * dt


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


def scipy_rhs(t, y, masses, G=1.0, eps2=0.0):
    n = len(masses)
    pos = y[: 3 * n].reshape(n, 3)
    vel = y[3 * n :].reshape(n, 3)
    acc = compute_acc(pos, masses, G, eps2)
    return np.concatenate([vel.ravel(), acc.ravel()])


def integrate_scipy_dop853(pos0, vel0, masses, t_eval, G=1.0, eps2=0.0, rtol=1e-13, atol=1e-14):
    n = len(masses)
    y0 = np.concatenate([pos0.ravel(), vel0.ravel()])
    sol = solve_ivp(
        scipy_rhs,
        (float(t_eval[0]), float(t_eval[-1])),
        y0,
        method="DOP853",
        t_eval=t_eval,
        args=(masses, G, eps2),
        rtol=rtol,
        atol=atol,
    )
    assert sol.success, sol.message
    pos_t = sol.y[: 3 * n, :].T.reshape(len(t_eval), n, 3)
    vel_t = sol.y[3 * n :, :].T.reshape(len(t_eval), n, 3)
    return pos_t, vel_t, int(sol.nfev)


# --- Analytical Kepler solver: M = E - e sin(E) ---
def solve_kepler_e(M: float, e: float, tol: float = 1e-14) -> float:
    E = M if e < 0.8 else math.pi
    for _ in range(40):
        f = E - e * math.sin(E) - M
        fp = 1.0 - e * math.cos(E)
        dE = f / fp
        E -= dE
        if abs(dE) < tol:
            break
    return E


def kepler_relative_state(t: float, a: float = 1.0, e: float = 0.5, mu: float = 1.0):
    n_mean = math.sqrt(mu / (a ** 3))
    M = n_mean * t
    E = solve_kepler_e(M, e)
    r = a * (1.0 - e * math.cos(E))
    x = a * (math.cos(E) - e)
    y = a * math.sqrt(1.0 - e * e) * math.sin(E)
    edot = n_mean / (1.0 - e * math.cos(E))
    vx = -a * math.sin(E) * edot
    vy = a * math.sqrt(1.0 - e * e) * math.cos(E) * edot
    return np.array([x, y, 0.0]), np.array([vx, vy, 0.0]), r


def run_eccentric_kepler_experiment():
    """Verify Euler, Verlet, RK4, Yoshida4 & SciPy DOP853 against analytical M = E - e sin(E)."""
    e = 0.5
    a = 1.0
    masses = np.array([0.5, 0.5])  # M_tot = 1, G = 1 => T = 2*pi
    T_orb = 2.0 * math.pi
    r0, v0, _ = kepler_relative_state(0.0, a=a, e=e, mu=1.0)
    pos0 = np.array([-0.5 * r0, 0.5 * r0])
    vel0 = np.array([-0.5 * v0, 0.5 * v0])
    e0 = compute_energy(pos0, vel0, masses)
    L0 = compute_ang_mom(pos0, vel0, masses)

    # Cross-check SciPy DOP853 vs analytical Kepler over 1 orbit
    t_eval = np.linspace(0.0, T_orb, 251)
    p_sp, v_sp, nfev_sp = integrate_scipy_dop853(pos0, vel0, masses, t_eval)
    err_sp = []
    for k, tk in enumerate(t_eval):
        ra, _, _ = kepler_relative_state(float(tk), a=a, e=e, mu=1.0)
        rel_num = p_sp[k, 1] - p_sp[k, 0]
        err_sp.append(float(np.linalg.norm(rel_num - ra)))

    # Timestep refinement on eccentric Kepler (T = 2*pi, h = 2*pi / N)
    N_list = [100, 200, 400, 800]
    dts = [T_orb / N for N in N_list]
    methods = [
        ("euler", step_euler, 1, C_ORANGE, "o", "-."),
        ("verlet", step_verlet, 2, C_GREEN, "s", "--"),
        ("rk4", step_rk4, 4, C_BLUE, "^", "-"),
        ("yoshida4", step_yoshida4, 4, C_PURPLE, "D", ":"),
    ]
    conv = {}
    sample_tracks = {}
    for name, fn, expected_p, col, mk, ls in methods:
        errs = []
        max_de = []
        max_dl = []
        for N, dt in zip(N_list, dts):
            p, v = pos0.copy(), vel0.copy()
            de_max = 0.0
            dl_max = 0.0
            track = []
            for k in range(N):
                p, v = fn(p, v, masses, dt)
                de = abs(compute_energy(p, v, masses) - e0) / abs(e0)
                dl = float(np.linalg.norm(compute_ang_mom(p, v, masses) - L0))
                if de > de_max:
                    de_max = de
                if dl > dl_max:
                    dl_max = dl
                if N == 200:
                    track.append((p[1] - p[0]).tolist())
            ra_end, _, _ = kepler_relative_state(T_orb, a=a, e=e, mu=1.0)
            errs.append(float(np.linalg.norm((p[1] - p[0]) - ra_end)))
            max_de.append(de_max)
            max_dl.append(dl_max)
            if N == 200:
                sample_tracks[name] = track
        # Observed order between finest refined pairs (avoiding float floor)
        orders = [math.log(errs[i] / max(errs[i + 1], 1e-16)) / math.log(2.0) for i in range(len(errs) - 1)]
        conv[name] = {
            "expectedOrder": expected_p,
            "dts": dts,
            "N_steps": N_list,
            "finalPosErrors": errs,
            "maxRelEnergyErrors": max_de,
            "maxAngMomErrors": max_dl,
            "observedOrders": orders,
        }

    # Plot Fig 1: Analytical vs Numerical Eccentric Kepler + Error vs Time
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(8.2, 3.3))
    r_ana = np.array([kepler_relative_state(float(tk), a=a, e=e, mu=1.0)[0] for tk in t_eval])
    ax1.plot(r_ana[:, 0], r_ana[:, 1], color=C_GRAY, lw=2.2, alpha=0.65, label="Analytical ($M=E-e\\sin E$)")
    tr_y4 = np.array(sample_tracks["yoshida4"])
    tr_eu = np.array(sample_tracks["euler"])
    ax1.plot(tr_y4[:, 0], tr_y4[:, 1], color=C_PURPLE, lw=1.1, ls="--", label="Yoshida4 ($N=200$)")
    ax1.plot(tr_eu[:, 0], tr_eu[:, 1], color=C_ORANGE, lw=1.0, ls=":", label="Euler ($N=200$, drifts)")
    ax1.scatter([0], [0], s=40, color="#000", zorder=6, label="Focus")
    ax1.set_aspect("equal", "box")
    ax1.set_xlabel("Relative $x$ (dimensionless)")
    ax1.set_ylabel("Relative $y$ (dimensionless)")
    ax1.set_title("(a) Eccentric Kepler Orbit ($e = 0.5$)")
    ax1.legend(loc="upper right", fontsize=7.1)

    ax2.semilogy(t_eval, np.maximum(err_sp, 1e-16), color=C_BLUE, lw=1.3, label="SciPy DOP853 vs Analytical")
    ax2.set_xlabel("Time $t$ (1 orbit, $T = 2\\pi$)")
    ax2.set_ylabel("Position error $\\|r_{\\mathrm{num}} - r_{\\mathrm{ana}}\\|_2$")
    ax2.set_title("(b) SciPy DOP853 Independent Check")
    ax2.legend(loc="lower right", fontsize=7.6)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig_kepler_eccentric.png")
    plt.close(fig)

    # Plot Fig 2: Log-log convergence on eccentric Kepler
    fig, ax = plt.subplots(figsize=(6.4, 3.45))
    for name, fn, expected_p, col, mk, ls in methods:
        d = conv[name]
        ax.loglog(d["dts"], d["finalPosErrors"], color=col, marker=mk, ls=ls, lw=1.4, markersize=5,
                  label=f"{name.upper()} (last $p={d['observedOrders'][-1]:.2f}$, exp. {expected_p})")
    # Reference slope lines
    dt_ref = np.array([dts[0], dts[-1]])
    ax.loglog(dt_ref, 0.25 * (dt_ref / dt_ref[0]) ** 1, color=C_GRAY, lw=0.7, ls=":", alpha=0.6)
    ax.loglog(dt_ref, 0.04 * (dt_ref / dt_ref[0]) ** 2, color=C_GRAY, lw=0.7, ls="--", alpha=0.6)
    ax.loglog(dt_ref, 0.002 * (dt_ref / dt_ref[0]) ** 4, color=C_GRAY, lw=0.7, ls="-.", alpha=0.6)
    ax.set_xlabel("Timestep $\\Delta t$ (dimensionless)")
    ax.set_ylabel("Final Relative Position Error (1 orbit)")
    ax.set_title("Eccentric Kepler ($e = 0.5$) Convergence Refinement")
    ax.legend(loc="lower right", fontsize=7.6)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig_convergence_eccentric.png")
    plt.close(fig)

    return {
        "eccentricity": e,
        "period": T_orb,
        "scipyDop853MaxPosError": float(max(err_sp)),
        "scipyDop853Nfev": nfev_sp,
        "convergence": conv,
    }


def run_figure_eight_crossval():
    """Cross-validate Figure-Eight choreography against SciPy DOP853 (rtol=1e-13, atol=1e-14)."""
    masses = np.array([1.0, 1.0, 1.0])
    pos0 = np.array([
        [0.97000436, -0.24308753, 0.0],
        [-0.97000436, 0.24308753, 0.0],
        [0.0, 0.0, 0.0],
    ])
    v3 = np.array([-0.93240737, -0.86473146, 0.0])
    vel0 = np.array([-0.5 * v3, -0.5 * v3, v3])
    T_period = 6.32591398
    dt = T_period / 1200.0
    t_eval = np.linspace(0.0, T_period, 1201)

    p_sp, v_sp, nfev_sp = integrate_scipy_dop853(pos0, vel0, masses, t_eval)
    e0 = compute_energy(pos0, vel0, masses)
    L0 = float(np.linalg.norm(compute_ang_mom(pos0, vel0, masses)))
    P0 = float(np.linalg.norm(compute_momentum(vel0, masses)))
    rec_sp = float(np.linalg.norm(p_sp[-1] - pos0))

    summary = {
        "period": T_period,
        "initialEnergy": e0,
        "initialAngMomNorm": L0,
        "initialLinMomNorm": P0,
        "scipyDop853": {
            "nfev": nfev_sp,
            "onePeriodPosRecurrence": rec_sp,
            "maxRelEnergyError": float(max(abs(compute_energy(p_sp[k], v_sp[k], masses) - e0) / abs(e0) for k in range(len(t_eval)))),
        },
        "methodsVsSciPy": {},
    }

    fig, ax = plt.subplots(figsize=(6.8, 3.35))
    for name, fn, col, ls in [("verlet", step_verlet, C_GREEN, "--"), ("rk4", step_rk4, C_BLUE, "-"), ("yoshida4", step_yoshida4, C_PURPLE, ":")]:
        p, v = pos0.copy(), vel0.copy()
        diffs = [0.0]
        de_max = 0.0
        for k in range(1, len(t_eval)):
            p, v = fn(p, v, masses, dt)
            diffs.append(float(np.linalg.norm(p - p_sp[k])))
            de = abs(compute_energy(p, v, masses) - e0) / abs(e0)
            if de > de_max:
                de_max = de
        rec = float(np.linalg.norm(p - pos0))
        summary["methodsVsSciPy"][name] = {
            "dt": dt,
            "maxPosDiffVsSciPy": float(max(diffs)),
            "finalPosDiffVsSciPy": float(diffs[-1]),
            "onePeriodPosRecurrence": rec,
            "maxRelEnergyError": de_max,
        }
        ax.semilogy(t_eval[1:], np.maximum(diffs[1:], 1e-16), color=col, ls=ls, lw=1.3, label=f"{name.upper()} vs SciPy DOP853")

    ax.set_xlabel("Simulation time $t$ (1 Figure-Eight period)")
    ax.set_ylabel("Position discrepancy $\\|r - r_{\\mathrm{DOP853}}\\|_2$")
    ax.set_title("Independent Cross-Validation: Figure-Eight ($N = 1200$ steps)")
    ax.legend(loc="lower right", fontsize=7.8)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig_scipy_crossval.png")
    plt.close(fig)
    return summary


def run_lagrange_and_softening():
    """Verify equal-mass Lagrange equilateral rigid rotation & softening physical-model shift."""
    # Equilateral triangle of side s = 1, m1=m2=m3=1, G=1 => omega = sqrt(3)
    s = 1.0
    R = s / math.sqrt(3.0)
    masses = np.array([1.0, 1.0, 1.0])
    angles = [0.0, 2.0 * math.pi / 3.0, 4.0 * math.pi / 3.0]
    omega = math.sqrt(3.0)
    pos0 = np.array([[R * math.cos(a), R * math.sin(a), 0.0] for a in angles])
    vel0 = np.array([[-omega * R * math.sin(a), omega * R * math.cos(a), 0.0] for a in angles])
    T_eq = 2.0 * math.pi / omega
    t_eval = np.array([0.0, T_eq])
    p_sp, _, _ = integrate_scipy_dop853(pos0, vel0, masses, t_eval)
    rec_eq = float(np.linalg.norm(p_sp[-1] - pos0))

    # Gascheau stability parameter for equal masses: K = (m1 m2 + m2 m3 + m3 m1)/(m1+m2+m3)^2 = 1/3 > 1/27
    K_equal = (1 + 1 + 1) / 9.0
    mu_routh = 0.5 * (1.0 - math.sqrt(23.0 / 27.0))

    # Softening sensitivity on Figure-Eight (1 period)
    p8 = np.array([[0.97000436, -0.24308753, 0.0], [-0.97000436, 0.24308753, 0.0], [0.0, 0.0, 0.0]])
    v3 = np.array([-0.93240737, -0.86473146, 0.0])
    v8 = np.array([-0.5 * v3, -0.5 * v3, v3])
    T8 = 6.32591398
    t_s = np.linspace(0.0, T8, 401)
    p_ref, _, _ = integrate_scipy_dop853(p8, v8, masses, t_s, eps2=0.0)

    eps_vals = [0.001, 0.01, 0.05, 0.15]
    soft_results = {}
    fig, ax = plt.subplots(figsize=(6.4, 3.25))
    for eps, col, ls in zip(eps_vals, [C_GREEN, C_BLUE, C_ORANGE, C_PURPLE], [":", "--", "-.", "-"]):
        p_e, _, _ = integrate_scipy_dop853(p8, v8, masses, t_s, eps2=eps * eps)
        diff = [float(np.linalg.norm(p_e[k] - p_ref[k])) for k in range(len(t_s))]
        soft_results[str(eps)] = {
            "eps2": eps * eps,
            "maxPosShiftFromUnsoftened": float(max(diff)),
            "finalPosShiftFromUnsoftened": float(diff[-1]),
        }
        ax.semilogy(t_s[1:], np.maximum(diff[1:], 1e-16), color=col, ls=ls, lw=1.35, label=f"$\\varepsilon = {eps}$ ($\\varepsilon^2 = {eps*eps:g}$)")

    ax.set_xlabel("Simulation time $t$ (1 Figure-Eight period)")
    ax.set_ylabel("Physical Model Shift $\\|r_\\varepsilon - r_0\\|_2$")
    ax.set_title("Plummer Softening Model Sensitivity (Figure-Eight)")
    ax.legend(loc="lower right", fontsize=7.6)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig_softening_sensitivity.png")
    plt.close(fig)

    return {
        "lagrangeEqualMass": {
            "period": T_eq,
            "onePeriodRecurrenceSciPy": rec_eq,
            "gascheauParameter": K_equal,
            "gascheauCriticalThreshold": 1.0 / 27.0,
            "linearlyStableEqualMass": bool(K_equal < 1.0 / 27.0),
            "routhRestrictedThreshold": mu_routh,
        },
        "softeningSensitivityFigureEight": soft_results,
    }


def main():
    t0 = time.perf_counter()
    results = {
        "suiteId": "TBD-XXII-INDEPENDENT-VALIDATION",
        "executedDate": "2026-12-20",
        "environment": {
            "python": sys.version.split()[0],
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "platform": platform.platform(),
        },
        "independentSolver": "scipy.integrate.solve_ivp (method=DOP853, rtol=1e-13, atol=1e-14)",
        "reboundExecuted": False,
        "reboundNote": "REBOUND not installed in runtime environment.",
        "eccentricKepler": run_eccentric_kepler_experiment(),
        "figureEightCrossValidation": run_figure_eight_crossval(),
        "lagrangeAndSoftening": run_lagrange_and_softening(),
    }
    results["runtimeSeconds"] = round(time.perf_counter() - t0, 3)

    out_path = RES_DIR / "results_xxii.json"
    raw = json.dumps(results, indent=2)
    out_path.write_text(raw, encoding="utf-8")
    sha = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    (RES_DIR / "results_xxii.sha256").write_text(sha + "  results_xxii.json\n", encoding="utf-8")
    print(f"Saved {out_path} (SHA-256: {sha[:16]}...) in {results['runtimeSeconds']}s")
    print("SciPy DOP853 Eccentric Kepler max pos err:", results["eccentricKepler"]["scipyDop853MaxPosError"])
    print("Figure-Eight DOP853 recurrence:", results["figureEightCrossValidation"]["scipyDop853"]["onePeriodPosRecurrence"])
    print("Figure-Eight Yoshida4 vs DOP853 max diff:", results["figureEightCrossValidation"]["methodsVsSciPy"]["yoshida4"]["maxPosDiffVsSciPy"])
    print("Lagrange equal-mass recurrence:", results["lagrangeAndSoftening"]["lagrangeEqualMass"]["onePeriodRecurrenceSciPy"])


if __name__ == "__main__":
    main()
