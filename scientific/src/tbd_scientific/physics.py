"""Authoritative classical Newtonian reference helpers (NumPy mirror of src/physics/*).

Strictly preserves the repository's softening convention:
  `softening_sq` == eps^2 (plummer_epsilon_squared)
  a_i = G * sum_{j != i} m_j * (r_j - r_i) / (|r_j - r_i|^2 + eps^2)^(3/2)
"""

from __future__ import annotations

import numpy as np


def compute_accelerations(
    pos: np.ndarray,
    masses: np.ndarray,
    G: float = 1.0,
    softening_sq: float = 0.0,
) -> np.ndarray:
    """Compute pairwise softened Newtonian accelerations for shape (N, 3)."""
    p = np.asarray(pos, dtype=np.float64)
    m = np.asarray(masses, dtype=np.float64)
    n = p.shape[0]
    acc = np.zeros_like(p)
    for i in range(n):
        for j in range(i + 1, n):
            diff = p[j] - p[i]
            dist_sq = float(np.dot(diff, diff)) + softening_sq
            if dist_sq <= 0.0:
                raise ZeroDivisionError(
                    f"Gravitational singularity between body {i} and body {j} (softening_sq={softening_sq})"
                )
            inv_dist3 = 1.0 / (dist_sq * np.sqrt(dist_sq))
            acc[i] += G * m[j] * inv_dist3 * diff
            acc[j] -= G * m[i] * inv_dist3 * diff
    return acc


def compute_energy(
    pos: np.ndarray,
    vel: np.ndarray,
    masses: np.ndarray,
    G: float = 1.0,
    softening_sq: float = 0.0,
) -> dict[str, float]:
    """Compute kinetic, softened gravitational potential, and total energy."""
    p = np.asarray(pos, dtype=np.float64)
    v = np.asarray(vel, dtype=np.float64)
    m = np.asarray(masses, dtype=np.float64)
    ke = 0.5 * float(np.sum(m[:, None] * (v * v)))
    pe = 0.0
    n = p.shape[0]
    for i in range(n):
        for j in range(i + 1, n):
            diff = p[j] - p[i]
            dist_sq = float(np.dot(diff, diff)) + softening_sq
            if dist_sq <= 0.0:
                raise ZeroDivisionError(
                    f"Potential energy singularity between body {i} and body {j}"
                )
            pe -= (G * m[i] * m[j]) / float(np.sqrt(dist_sq))
    return {"KE": ke, "PE": pe, "total": ke + pe}


def compute_momentum(vel: np.ndarray, masses: np.ndarray) -> np.ndarray:
    """Compute total linear momentum P = sum m_i v_i."""
    v = np.asarray(vel, dtype=np.float64)
    m = np.asarray(masses, dtype=np.float64)
    return np.sum(m[:, None] * v, axis=0)


def compute_angular_momentum(
    pos: np.ndarray,
    vel: np.ndarray,
    masses: np.ndarray,
) -> np.ndarray:
    """Compute total angular momentum L = sum r_i x (m_i v_i)."""
    p = np.asarray(pos, dtype=np.float64)
    v = np.asarray(vel, dtype=np.float64)
    m = np.asarray(masses, dtype=np.float64)
    return np.sum(m[:, None] * np.cross(p, v), axis=0)


def rk4_step(
    pos: np.ndarray,
    vel: np.ndarray,
    masses: np.ndarray,
    G: float,
    dt: float,
    softening_sq: float = 0.0,
) -> tuple[np.ndarray, np.ndarray]:
    """Classical 4th-order Runge-Kutta step matching src/physics/integrators.js."""
    p0 = np.asarray(pos, dtype=np.float64)
    v0 = np.asarray(vel, dtype=np.float64)

    def deriv(p: np.ndarray, v: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        return v, compute_accelerations(p, masses, G=G, softening_sq=softening_sq)

    k1p, k1v = deriv(p0, v0)
    k2p, k2v = deriv(p0 + 0.5 * dt * k1p, v0 + 0.5 * dt * k1v)
    k3p, k3v = deriv(p0 + 0.5 * dt * k2p, v0 + 0.5 * dt * k2v)
    k4p, k4v = deriv(p0 + dt * k3p, v0 + dt * k3v)

    p1 = p0 + (dt / 6.0) * (k1p + 2.0 * k2p + 2.0 * k3p + k4p)
    v1 = v0 + (dt / 6.0) * (k1v + 2.0 * k2v + 2.0 * k3v + k4v)
    return p1, v1


def integrate_rk4_substeps(
    pos: np.ndarray,
    vel: np.ndarray,
    masses: np.ndarray,
    G: float,
    duration: float,
    softening_sq: float = 0.0,
    max_substep: float = 0.01,
) -> tuple[np.ndarray, np.ndarray]:
    """Advance classical RK4 reference solver across `duration` with bounded substeps."""
    if duration <= 0.0:
        return np.asarray(pos, dtype=np.float64).copy(), np.asarray(vel, dtype=np.float64).copy()
    n_sub = max(1, int(np.ceil(duration / max_substep)))
    h = duration / n_sub
    p = np.asarray(pos, dtype=np.float64).copy()
    v = np.asarray(vel, dtype=np.float64).copy()
    for _ in range(n_sub):
        p, v = rk4_step(p, v, masses, G=G, dt=h, softening_sq=softening_sq)
    return p, v
