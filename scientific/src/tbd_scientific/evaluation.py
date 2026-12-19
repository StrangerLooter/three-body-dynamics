"""Held-out grouped-split evaluation pipeline for Phase 2 Neural Lab baselines.

Evaluates:
- Naive Persistence baseline (`ml-prediction` comparator)
- Constant-Velocity kinematic baseline (`a = 0`)
- Ridge Linear State-Transition model (Baseline 1, `ml-prediction`)
- Windowed Sequence MLP (Baseline 2, `ml-prediction`)
- Classical RK4 reference stepper (`reference-numerical`, authoritative physics)

Reports raw & nondimensional position/velocity RMSE/MAE, energy drift |ΔE|,
angular-momentum drift |ΔL|, short-horizon multi-step rollout curves,
inference latency, parameter counts, and per-regime / OOD breakdowns.
"""

from __future__ import annotations

import platform
import time
from typing import Any

import numpy as np

from .dataset_loader import (
    build_transition_windows,
    partition_completed_and_failures,
    trajectory_to_nondim_arrays,
    validate_grouped_split_no_leakage,
)
from .models import (
    ConstantVelocityBaseline,
    PersistenceBaseline,
    RidgeTransitionModel,
    WindowedSequenceMLP,
)
from .physics import (
    compute_angular_momentum,
    compute_energy,
    integrate_rk4_substeps,
)
from .schemas import DatasetPayload, TrajectoryRecord

REPORT_SCHEMA_VERSION = "1.0.0"


def _rmse(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.sqrt(np.mean((a - b) ** 2)))


def _mae(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.mean(np.abs(a - b)))


def _predict_classical_rk4_one_step(tr: TrajectoryRecord, sample_idx: int) -> tuple[np.ndarray, np.ndarray]:
    """Advance authoritative classical RK4 from sample `sample_idx` to `sample_idx + 1`."""
    s0 = tr.samples[sample_idx]
    s1 = tr.samples[sample_idx + 1]
    dt = s1.t - s0.t
    p0 = np.asarray(s0.pos, dtype=np.float64)
    v0 = np.asarray(s0.vel, dtype=np.float64)
    masses = np.asarray(tr.config.masses, dtype=np.float64)
    return integrate_rk4_substeps(
        p0,
        v0,
        masses,
        G=tr.config.G,
        duration=dt,
        softening_sq=tr.config.softeningSq,
        max_substep=min(tr.config.dt, 0.01),
    )


def _compute_conservation_drifts_for_pred(
    tr: TrajectoryRecord,
    pred_pos_raw: np.ndarray,
    pred_vel_raw: np.ndarray,
    sample_idx: int,
) -> tuple[float, float, float]:
    """Compute (|ΔE|, |ΔE|/max(|E0|, E_scale), |ΔL|) relative to trajectory initial sample."""
    s0 = tr.samples[0]
    masses = np.asarray(tr.config.masses, dtype=np.float64)
    e0 = s0.diagnostics.Etot
    l0 = np.asarray(s0.diagnostics.L, dtype=np.float64)
    e_star = tr.config.characteristicScales.EStar
    e_scale = max(1e-6, e_star * 1e-9)

    e_pred = compute_energy(
        pred_pos_raw,
        pred_vel_raw,
        masses,
        G=tr.config.G,
        softening_sq=tr.config.softeningSq,
    )["total"]
    l_pred = compute_angular_momentum(pred_pos_raw, pred_vel_raw, masses)
    de = abs(e_pred - e0)
    rel_de = de / max(abs(e0), e_scale)
    dl = float(np.linalg.norm(l_pred - l0))
    return float(de), float(rel_de), float(dl)


def _evaluate_model_on_trajectories(
    model_id: str,
    model: Any,
    trajectories: list[TrajectoryRecord],
    *,
    window_size: int,
    feature_mode: str,
    rollout_horizon: int = 3,
) -> dict[str, Any]:
    """Evaluate a model (or classical RK4 reference) across a list of trajectories."""
    pos_err_sq_nd: list[float] = []
    vel_err_sq_nd: list[float] = []
    pos_abs_nd: list[float] = []
    vel_abs_nd: list[float] = []
    pos_err_sq_raw: list[float] = []
    vel_err_sq_raw: list[float] = []
    de_list: list[float] = []
    rel_de_list: list[float] = []
    dl_list: list[float] = []

    horizon_pos_sq: dict[int, list[float]] = {k: [] for k in range(1, rollout_horizon + 1)}
    horizon_vel_sq: dict[int, list[float]] = {k: [] for k in range(1, rollout_horizon + 1)}

    total_windows = 0
    total_infer_ms = 0.0
    per_regime: dict[str, dict[str, Any]] = {}

    for tr in trajectories:
        if tr.terminationReason != "completed":
            continue
        arr = trajectory_to_nondim_arrays(tr)
        states = arr["state"]
        dts = arr["dt"]
        n = states.shape[0]
        if n <= window_size:
            continue

        cs = tr.config.characteristicScales
        l_star, v_star = cs.LStar, cs.VStar
        regime_key = tr.splitGroup.regimeId
        reg_bucket = per_regime.setdefault(
            regime_key,
            {
                "split": tr.split,
                "unitKey": tr.config.unitKey,
                "trajectoryCount": 0,
                "windowCount": 0,
                "posSqNd": [],
                "velSqNd": [],
                "posAbsNd": [],
                "velAbsNd": [],
                "posSqRaw": [],
                "velSqRaw": [],
                "de": [],
                "relDe": [],
                "dl": [],
            },
        )
        reg_bucket["trajectoryCount"] += 1

        for idx in range(window_size - 1, n - 1):
            true_next_nd = states[idx + 1]
            true_pos_nd = true_next_nd[:9]
            true_vel_nd = true_next_nd[9:18]

            t0 = time.perf_counter()
            if feature_mode == "rk4_ref":
                pred_pos_raw, pred_vel_raw = _predict_classical_rk4_one_step(tr, idx)
                pred_pos_nd = (pred_pos_raw / l_star).reshape(9)
                pred_vel_nd = (pred_vel_raw / v_star).reshape(9)
            else:
                dt_val = np.array([dts[idx]], dtype=np.float64)
                if feature_mode == "seq":
                    feat = np.concatenate([states[idx - window_size + 1 : idx + 1].reshape(-1), dt_val])[None, :]
                else:
                    feat = np.concatenate([states[idx], dt_val])[None, :]
                pred_nd = model.predict_state(feat)[0]
                pred_pos_nd = pred_nd[:9]
                pred_vel_nd = pred_nd[9:18]
                pred_pos_raw = (pred_pos_nd * l_star).reshape(3, 3)
                pred_vel_raw = (pred_vel_nd * v_star).reshape(3, 3)
            total_infer_ms += (time.perf_counter() - t0) * 1000.0

            dp_nd = pred_pos_nd - true_pos_nd
            dv_nd = pred_vel_nd - true_vel_nd
            dp_raw = dp_nd * l_star
            dv_raw = dv_nd * v_star

            de, rel_de, dl = _compute_conservation_drifts_for_pred(tr, pred_pos_raw, pred_vel_raw, idx)

            p_sq_nd = float(np.mean(dp_nd * dp_nd))
            v_sq_nd = float(np.mean(dv_nd * dv_nd))
            p_abs_nd = float(np.mean(np.abs(dp_nd)))
            v_abs_nd = float(np.mean(np.abs(dv_nd)))
            p_sq_raw = float(np.mean(dp_raw * dp_raw))
            v_sq_raw = float(np.mean(dv_raw * dv_raw))

            pos_err_sq_nd.append(p_sq_nd)
            vel_err_sq_nd.append(v_sq_nd)
            pos_abs_nd.append(p_abs_nd)
            vel_abs_nd.append(v_abs_nd)
            pos_err_sq_raw.append(p_sq_raw)
            vel_err_sq_raw.append(v_sq_raw)
            de_list.append(de)
            rel_de_list.append(rel_de)
            dl_list.append(dl)

            reg_bucket["windowCount"] += 1
            reg_bucket["posSqNd"].append(p_sq_nd)
            reg_bucket["velSqNd"].append(v_sq_nd)
            reg_bucket["posAbsNd"].append(p_abs_nd)
            reg_bucket["velAbsNd"].append(v_abs_nd)
            reg_bucket["posSqRaw"].append(p_sq_raw)
            reg_bucket["velSqRaw"].append(v_sq_raw)
            reg_bucket["de"].append(de)
            reg_bucket["relDe"].append(rel_de)
            reg_bucket["dl"].append(dl)
            total_windows += 1

        # Autoregressive rollout from earliest full window
        if n > window_size + rollout_horizon - 1:
            start = window_size - 1
            if feature_mode == "rk4_ref":
                p_cur = np.asarray(tr.samples[start].pos, dtype=np.float64)
                v_cur = np.asarray(tr.samples[start].vel, dtype=np.float64)
                masses = np.asarray(tr.config.masses, dtype=np.float64)
                for h in range(1, rollout_horizon + 1):
                    dt_raw = tr.samples[start + h].t - tr.samples[start + h - 1].t
                    p_cur, v_cur = integrate_rk4_substeps(
                        p_cur,
                        v_cur,
                        masses,
                        G=tr.config.G,
                        duration=dt_raw,
                        softening_sq=tr.config.softeningSq,
                        max_substep=min(tr.config.dt, 0.01),
                    )
                    true_s = states[start + h]
                    dp = (p_cur / l_star).reshape(9) - true_s[:9]
                    dv = (v_cur / v_star).reshape(9) - true_s[9:18]
                    horizon_pos_sq[h].append(float(np.mean(dp * dp)))
                    horizon_vel_sq[h].append(float(np.mean(dv * dv)))
            else:
                hist = [states[k].copy() for k in range(start - window_size + 1, start + 1)]
                for h in range(1, rollout_horizon + 1):
                    dt_val = np.array([dts[start + h - 1]], dtype=np.float64)
                    if feature_mode == "seq":
                        feat = np.concatenate([np.concatenate(hist[-window_size:]), dt_val])[None, :]
                    else:
                        feat = np.concatenate([hist[-1], dt_val])[None, :]
                    pred_s = model.predict_state(feat)[0]
                    hist.append(pred_s)
                    true_s = states[start + h]
                    horizon_pos_sq[h].append(float(np.mean((pred_s[:9] - true_s[:9]) ** 2)))
                    horizon_vel_sq[h].append(float(np.mean((pred_s[9:18] - true_s[9:18]) ** 2)))

    regime_metrics: dict[str, dict[str, Any]] = {}
    for rk, b in per_regime.items():
        if b["windowCount"] == 0:
            continue
        regime_metrics[rk] = {
            "split": b["split"],
            "unitKey": b["unitKey"],
            "trajectoryCount": b["trajectoryCount"],
            "windowCount": b["windowCount"],
            "positionRmse": float(np.sqrt(np.mean(b["posSqNd"]))),
            "positionMae": float(np.mean(b["posAbsNd"])),
            "velocityRmse": float(np.sqrt(np.mean(b["velSqNd"]))),
            "velocityMae": float(np.mean(b["velAbsNd"])),
            "positionRmseRaw": float(np.sqrt(np.mean(b["posSqRaw"]))),
            "velocityRmseRaw": float(np.sqrt(np.mean(b["velSqRaw"]))),
            "energyDriftMean": float(np.mean(b["de"])),
            "energyDriftMax": float(np.max(b["de"])),
            "relEnergyDriftMax": float(np.max(b["relDe"])),
            "angularMomentumDriftMean": float(np.mean(b["dl"])),
            "angularMomentumDriftMax": float(np.max(b["dl"])),
        }

    if total_windows == 0:
        return {
            "windowCount": 0,
            "positionRmse": None,
            "positionMae": None,
            "velocityRmse": None,
            "velocityMae": None,
            "positionRmseRaw": None,
            "velocityRmseRaw": None,
            "energyDriftMean": None,
            "energyDriftMax": None,
            "relEnergyDriftMax": None,
            "angularMomentumDriftMean": None,
            "angularMomentumDriftMax": None,
            "inferenceLatencyMsPerStep": None,
            "horizonCurve": [],
            "byRegime": regime_metrics,
        }

    horizon_curve = [
        {
            "step": h,
            "positionRmse": float(np.sqrt(np.mean(horizon_pos_sq[h]))),
            "velocityRmse": float(np.sqrt(np.mean(horizon_vel_sq[h]))),
            "trajectoryCount": len(horizon_pos_sq[h]),
        }
        for h in range(1, rollout_horizon + 1)
        if horizon_pos_sq[h]
    ]

    return {
        "windowCount": total_windows,
        "positionRmse": float(np.sqrt(np.mean(pos_err_sq_nd))),
        "positionMae": float(np.mean(pos_abs_nd)),
        "velocityRmse": float(np.sqrt(np.mean(vel_err_sq_nd))),
        "velocityMae": float(np.mean(vel_abs_nd)),
        "positionRmseRaw": float(np.sqrt(np.mean(pos_err_sq_raw))),
        "velocityRmseRaw": float(np.sqrt(np.mean(vel_err_sq_raw))),
        "energyDriftMean": float(np.mean(de_list)),
        "energyDriftMax": float(np.max(de_list)),
        "relEnergyDriftMax": float(np.max(rel_de_list)),
        "angularMomentumDriftMean": float(np.mean(dl_list)),
        "angularMomentumDriftMax": float(np.max(dl_list)),
        "inferenceLatencyMsPerStep": total_infer_ms / max(total_windows, 1),
        "horizonCurve": horizon_curve,
        "byRegime": regime_metrics,
    }


def run_phase2_evaluation(
    dataset: DatasetPayload,
    digests: dict[str, str],
    *,
    window_size: int = 3,
    ridge_alpha: float = 1.0,
    mlp_hidden_dim: int = 32,
    mlp_epochs: int = 200,
    mlp_learning_rate: float = 0.01,
    mlp_l2_reg: float = 1e-2,
    seed: int = 42,
    rollout_horizon: int = 3,
) -> dict[str, Any]:
    """Run the complete held-out grouped-split Phase 2 baseline evaluation."""
    validate_grouped_split_no_leakage(dataset.trajectories)
    completed, failures = partition_completed_and_failures(dataset)

    splits: dict[str, list[TrajectoryRecord]] = {
        "train": [t for t in completed if t.split == "train"],
        "val": [t for t in completed if t.split == "val"],
        "test": [t for t in completed if t.split == "test"],
        "ood": [t for t in completed if t.split == "ood"],
    }
    if not splits["train"]:
        raise ValueError("Dataset has no completed training trajectories")

    train_windows = build_transition_windows(splits["train"], window_size=window_size)
    if train_windows["X_one"].shape[0] == 0:
        raise ValueError(f"No training windows produced with window_size={window_size}")

    persistence = PersistenceBaseline()
    const_vel = ConstantVelocityBaseline()
    ridge = RidgeTransitionModel(alpha=ridge_alpha, seed=seed)
    mlp = WindowedSequenceMLP(
        window_size=window_size,
        hidden_dim=mlp_hidden_dim,
        epochs=mlp_epochs,
        learning_rate=mlp_learning_rate,
        l2_reg=mlp_l2_reg,
        seed=seed,
    )

    p_fit = persistence.fit(train_windows["X_one"], train_windows["y_delta"])
    cv_fit = const_vel.fit(train_windows["X_one"], train_windows["y_delta"])
    ridge_fit = ridge.fit(train_windows["X_one"], train_windows["y_delta"])
    mlp_fit = mlp.fit(train_windows["X_seq"], train_windows["y_delta"])

    specs = [
        {
            "id": "classical-rk4-ref",
            "name": "Classical RK4 Reference Solver",
            "version": "1.0.0",
            "architecture": "4th-order Runge-Kutta (substepped Newtonian gravity)",
            "methodLabel": "reference-numerical",
            "task": "one-step-and-short-horizon",
            "model": None,
            "featureMode": "rk4_ref",
            "fitStats": {"trainTimeMs": 0.0, "parameterCount": 0, "serializedBytes": 0},
            "hyperparameters": {"maxSubstep": 0.01},
        },
        {
            "id": const_vel.model_id,
            "name": const_vel.model_name,
            "version": const_vel.model_version,
            "architecture": const_vel.architecture,
            "methodLabel": "reference-numerical",
            "task": "one-step-and-short-horizon",
            "model": const_vel,
            "featureMode": "one",
            "fitStats": cv_fit,
            "hyperparameters": {},
        },
        {
            "id": persistence.model_id,
            "name": persistence.model_name,
            "version": persistence.model_version,
            "architecture": persistence.architecture,
            "methodLabel": persistence.method_label,
            "task": "one-step-and-short-horizon",
            "model": persistence,
            "featureMode": "one",
            "fitStats": p_fit,
            "hyperparameters": {},
        },
        {
            "id": ridge.model_id,
            "name": ridge.model_name,
            "version": ridge.model_version,
            "architecture": ridge.architecture,
            "methodLabel": "ml-prediction",
            "task": "one-step-and-short-horizon",
            "model": ridge,
            "featureMode": "one",
            "fitStats": ridge_fit,
            "hyperparameters": {"alpha": ridge_alpha, "seed": seed},
        },
        {
            "id": mlp.model_id,
            "name": mlp.model_name,
            "version": mlp.model_version,
            "architecture": mlp.architecture,
            "methodLabel": "ml-prediction",
            "task": "one-step-and-short-horizon",
            "model": mlp,
            "featureMode": "seq",
            "fitStats": mlp_fit,
            "hyperparameters": {
                "windowSize": window_size,
                "hiddenDim": mlp_hidden_dim,
                "epochs": mlp_epochs,
                "learningRate": mlp_learning_rate,
                "l2Reg": mlp_l2_reg,
                "seed": seed,
            },
        },
    ]

    model_reports: list[dict[str, Any]] = []
    for sp in specs:
        split_metrics = {
            split_name: _evaluate_model_on_trajectories(
                sp["id"],
                sp["model"],
                split_trajs,
                window_size=window_size,
                feature_mode=sp["featureMode"],
                rollout_horizon=rollout_horizon,
            )
            for split_name, split_trajs in splits.items()
        }
        model_reports.append(
            {
                "id": sp["id"],
                "name": sp["name"],
                "version": sp["version"],
                "architecture": sp["architecture"],
                "methodLabel": sp["methodLabel"],
                "task": sp["task"],
                "isReferenceSolver": sp["id"] == "classical-rk4-ref",
                "hyperparameters": sp["hyperparameters"],
                "training": sp["fitStats"],
                "metrics": split_metrics,
            }
        )

    return {
        "schemaVersion": REPORT_SCHEMA_VERSION,
        "reportId": "phase2-neural-baseline-v1",
        "dataset": {
            "datasetId": dataset.manifest.datasetId,
            "schemaVersion": dataset.manifest.schemaVersion,
            "softeningConvention": dataset.manifest.softeningConvention,
            "canonicalChecksum": digests["canonicalChecksum"],
            "fileSha256": digests["fileSha256"],
            "trajectoryCount": len(dataset.trajectories),
            "completedTrajectoryCount": len(completed),
            "excludedFailureCount": len(failures),
            "splitCounts": {k: len(v) for k, v in splits.items()},
            "oodRegimes": sorted({t.splitGroup.regimeId for t in splits["ood"]}),
            "excludedFailures": [
                {
                    "id": t.id,
                    "split": t.split,
                    "regimeId": t.splitGroup.regimeId,
                    "terminationReason": t.terminationReason,
                    "verificationStatus": t.provenance.verificationStatus,
                }
                for t in failures
            ],
        },
        "protocol": {
            "splitStrategy": "grouped_disjoint",
            "groupBy": ["familyId", "regimeId", "seed"],
            "windowSize": window_size,
            "rolloutHorizon": rollout_horizon,
            "seed": seed,
            "metricUnits": "nondimensionalized by per-trajectory characteristicScales (L*, V* = L*/T*); raw-unit RMSE also reported",
            "normalizationFitScope": "train split only",
        },
        "environment": {
            "pythonVersion": platform.python_version(),
            "numpyVersion": np.__version__,
            "platform": platform.platform(),
        },
        "models": model_reports,
        "scientificClaims": {
            "mlReplacesReferenceSolver": False,
            "generalizationProven": False,
            "conservationGuaranteedByML": False,
            "summary": (
                "Pipeline-validation baseline on the small 8-trajectory sample fixture "
                "(tbd-sample-reference-v1). Authoritative physics remains the classical "
                "numerical solver; learned models are strictly evaluated as comparative "
                "ml-prediction baselines."
            ),
        },
        "limitations": [
            "tbd-sample-reference-v1 contains only 8 trajectories (4 completed train, 1 val, 1 test, 1 completed OOD, 1 singularity failure fixture), which is far too small for research-grade generalization claims.",
            "Train/val/test/OOD trajectories span heterogeneous physical regimes (periodic choreography, central configuration, hierarchical triple, CR3BP, astronomical AU/yr, chaotic scattering); nondimensionalization aligns scales but does not make dynamics identically distributed.",
            "Ridge and Windowed MLP predict unconstrained state increments and do NOT enforce symplectic structure, energy conservation, or angular-momentum conservation.",
            "Short-horizon rollout errors (H=3) demonstrate compounding drift even on small horizons; long-horizon chaotic trajectory matching is not scientifically meaningful due to exponential sensitivity.",
            "Pure NumPy baselines are intentionally lightweight CPU benchmarks (no torch/jax/GPU).",
        ],
    }
