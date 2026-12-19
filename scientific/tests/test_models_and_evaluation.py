"""Tests for physics cross-checks, baseline models, MLP determinism, and evaluation pipeline."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest

from tbd_scientific.dataset_loader import (
    build_transition_windows,
    load_dataset_json,
    partition_completed_and_failures,
)
from tbd_scientific.evaluation import run_phase2_evaluation
from tbd_scientific.models import (
    ConstantVelocityBaseline,
    PersistenceBaseline,
    RidgeTransitionModel,
    WindowedSequenceMLP,
)
from tbd_scientific.physics import (
    compute_accelerations,
    compute_angular_momentum,
    compute_energy,
    compute_momentum,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_PATH = REPO_ROOT / "docs" / "datasets" / "sample-three-body-v1.json"


def test_python_physics_matches_js_sample_dataset_to_machine_precision() -> None:
    dataset, _ = load_dataset_json(SAMPLE_PATH, verify_canonical_checksum=True)
    completed, _ = partition_completed_and_failures(dataset)
    for tr in completed:
        masses = np.asarray(tr.config.masses, dtype=np.float64)
        for sample in tr.samples:
            pos = np.asarray(sample.pos, dtype=np.float64)
            vel = np.asarray(sample.vel, dtype=np.float64)
            acc = compute_accelerations(pos, masses, G=tr.config.G, softening_sq=tr.config.softeningSq)
            e = compute_energy(pos, vel, masses, G=tr.config.G, softening_sq=tr.config.softeningSq)
            p = compute_momentum(vel, masses)
            l_vec = compute_angular_momentum(pos, vel, masses)

            np.testing.assert_allclose(acc, np.asarray(sample.acc), rtol=1e-12, atol=1e-12)
            assert abs(e["KE"] - sample.diagnostics.KE) < 1e-12 * max(1.0, abs(e["KE"]))
            assert abs(e["PE"] - sample.diagnostics.PE) < 1e-12 * max(1.0, abs(e["PE"]))
            assert abs(e["total"] - sample.diagnostics.Etot) < 1e-12 * max(1.0, abs(e["total"]))
            np.testing.assert_allclose(p, np.asarray(sample.diagnostics.P), rtol=1e-12, atol=1e-12)
            np.testing.assert_allclose(l_vec, np.asarray(sample.diagnostics.L), rtol=1e-12, atol=1e-12)


def test_singularity_raises_with_zero_softening() -> None:
    pos = np.array([[0.0, 0.0, 0.0], [0.0, 0.0, 0.0], [1.0, 0.0, 0.0]])
    masses = np.array([1.0, 1.0, 1.0])
    with pytest.raises(ZeroDivisionError, match="singularity"):
        compute_accelerations(pos, masses, G=1.0, softening_sq=0.0)


def test_ridge_and_mlp_determinism_l2_and_json_roundtrip() -> None:
    dataset, _ = load_dataset_json(SAMPLE_PATH, verify_canonical_checksum=True)
    completed, _ = partition_completed_and_failures(dataset)
    train_trajs = [t for t in completed if t.split == "train"]
    w = build_transition_windows(train_trajs, window_size=3)

    # Persistence & constant velocity sanity
    p_base = PersistenceBaseline()
    p_base.fit(w["X_one"], w["y_delta"])
    np.testing.assert_allclose(p_base.predict_delta(w["X_one"]), 0.0)

    cv_base = ConstantVelocityBaseline()
    cv_base.fit(w["X_one"], w["y_delta"])
    cv_pred = cv_base.predict_state(w["X_one"])
    assert np.all(np.isfinite(cv_pred))

    # Ridge determinism + L2 shrinkage
    r1 = RidgeTransitionModel(alpha=0.1, seed=7)
    r2 = RidgeTransitionModel(alpha=0.1, seed=7)
    r_high = RidgeTransitionModel(alpha=100.0, seed=7)
    r1.fit(w["X_one"], w["y_delta"])
    r2.fit(w["X_one"], w["y_delta"])
    r_high.fit(w["X_one"], w["y_delta"])
    np.testing.assert_array_equal(r1.predict_state(w["X_one"]), r2.predict_state(w["X_one"]))
    assert np.linalg.norm(r_high.weights) < np.linalg.norm(r1.weights)

    r_reloaded = RidgeTransitionModel.from_dict(json.loads(json.dumps(r1.to_dict())))
    np.testing.assert_allclose(r_reloaded.predict_state(w["X_one"]), r1.predict_state(w["X_one"]))

    # MLP determinism + loss reduction + JSON-only roundtrip
    m1 = WindowedSequenceMLP(window_size=3, hidden_dim=16, epochs=40, l2_reg=1e-2, seed=123)
    m2 = WindowedSequenceMLP(window_size=3, hidden_dim=16, epochs=40, l2_reg=1e-2, seed=123)
    s1 = m1.fit(w["X_seq"], w["y_delta"])
    m2.fit(w["X_seq"], w["y_delta"])
    assert s1["finalLoss"] < s1["initialLoss"]
    pred1 = m1.predict_state(w["X_seq"])
    pred2 = m2.predict_state(w["X_seq"])
    assert np.all(np.isfinite(pred1))
    np.testing.assert_array_equal(pred1, pred2)

    m_reloaded = WindowedSequenceMLP.from_dict(json.loads(json.dumps(m1.to_dict())))
    np.testing.assert_allclose(m_reloaded.predict_state(w["X_seq"]), pred1)


def test_from_dict_rejects_corrupted_weights_zero_std_and_bad_shapes() -> None:
    with pytest.raises(ValueError, match="non-finite"):
        RidgeTransitionModel.from_dict({
            "alpha": 1.0,
            "xMean": [0.0] * 19,
            "xStd": [1.0] * 19,
            "yMean": [0.0] * 18,
            "yStd": [1.0] * 18,
            "weights": [[float("nan")] * 18] * 19,
            "bias": [0.0] * 18,
        })
    with pytest.raises(ValueError, match="shape"):
        RidgeTransitionModel.from_dict({
            "alpha": 1.0,
            "xMean": [0.0] * 19,
            "xStd": [1.0] * 19,
            "yMean": [0.0] * 18,
            "yStd": [1.0] * 18,
            "weights": [[0.0] * 18] * 5,
            "bias": [0.0] * 18,
        })
    with pytest.raises(ValueError, match="strictly positive"):
        WindowedSequenceMLP.from_dict({
            "config": {"windowSize": 3, "hiddenDim": 4, "epochs": 1, "learningRate": 0.01, "l2Reg": 0.0, "seed": 1},
            "xMean": [0.0] * 5,
            "xStd": [0.0] * 5,
            "yMean": [0.0] * 2,
            "yStd": [1.0] * 2,
            "w1": [[0.0] * 4] * 5,
            "b1": [0.0] * 4,
            "w2": [[0.0] * 4] * 4,
            "b2": [0.0] * 4,
            "w3": [[0.0] * 2] * 4,
            "b3": [0.0] * 2,
        })


def test_mlp_rejects_unbounded_epochs_and_bad_inputs() -> None:
    with pytest.raises(ValueError, match="epochs"):
        WindowedSequenceMLP(epochs=99999)
    with pytest.raises(ValueError, match="hidden_dim"):
        WindowedSequenceMLP(hidden_dim=1024)
    model = WindowedSequenceMLP(window_size=3, hidden_dim=8, epochs=5)
    with pytest.raises(ValueError, match="non-finite"):
        bad_x = np.zeros((4, 55))
        bad_x[0, 0] = np.nan
        model.fit(bad_x, np.zeros((4, 18)))


def test_evaluation_pipeline_outputs_all_splits_and_excludes_failures() -> None:
    dataset, digests = load_dataset_json(SAMPLE_PATH, verify_canonical_checksum=True)
    report = run_phase2_evaluation(dataset, digests, mlp_epochs=25, mlp_hidden_dim=16, seed=42)

    assert report["schemaVersion"] == "1.0.0"
    assert report["scientificClaims"]["mlReplacesReferenceSolver"] is False
    assert report["dataset"]["excludedFailureCount"] == 1
    assert report["dataset"]["excludedFailures"][0]["id"] == "singularity_demo_s999"
    assert report["dataset"]["oodRegimes"] == ["chaotic_scattering"]

    ids = [m["id"] for m in report["models"]]
    assert ids == [
        "classical-rk4-ref",
        "constant-velocity-v1",
        "persistence-v1",
        "ridge-transition-v1",
        "windowed-seq-mlp-v1",
    ]
    by_id = {m["id"]: m for m in report["models"]}
    assert by_id["classical-rk4-ref"]["methodLabel"] == "reference-numerical"
    assert by_id["classical-rk4-ref"]["isReferenceSolver"] is True
    assert by_id["ridge-transition-v1"]["methodLabel"] == "ml-prediction"
    assert by_id["windowed-seq-mlp-v1"]["methodLabel"] == "ml-prediction"

    # Reference RK4 must beat learned ML models on held-out test set position RMSE
    assert (
        by_id["classical-rk4-ref"]["metrics"]["test"]["positionRmse"]
        < by_id["windowed-seq-mlp-v1"]["metrics"]["test"]["positionRmse"]
    )
    assert len(by_id["windowed-seq-mlp-v1"]["metrics"]["test"]["horizonCurve"]) == 3
    # Strict JSON safety: reject NaN/Infinity tokens
    json.dumps(report, allow_nan=False)
