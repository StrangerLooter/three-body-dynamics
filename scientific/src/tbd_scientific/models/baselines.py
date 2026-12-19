"""Classical naive baselines and Baseline 1 (Ridge linear state-transition model)."""

from __future__ import annotations

import json
import time
from typing import Any

import numpy as np


class PersistenceBaseline:
    """Naive persistence baseline: predicts zero state change (y_{t+1} = y_t)."""

    model_id = "persistence-v1"
    model_name = "Naive Persistence"
    model_version = "1.0.0"
    architecture = "naive non-learned baseline (state_{t+1} = state_t)"
    method_label = "reference-numerical"

    def fit(self, X: np.ndarray, y_delta: np.ndarray) -> dict[str, float]:
        return {"trainTimeMs": 0.0, "parameterCount": 0, "serializedBytes": 2}

    def predict_delta(self, X: np.ndarray) -> np.ndarray:
        x_arr = np.asarray(X, dtype=np.float64)
        return np.zeros((x_arr.shape[0], 18), dtype=np.float64)

    def predict_state(self, X: np.ndarray) -> np.ndarray:
        x_arr = np.asarray(X, dtype=np.float64)
        # Last 18 state elements precede dt column in both X_one (19) and X_seq (W*18+1)
        return x_arr[:, -19:-1].copy()

    def parameter_count(self) -> int:
        return 0

    def to_dict(self) -> dict[str, Any]:
        return {"modelId": self.model_id, "version": self.model_version, "params": {}}


class ConstantVelocityBaseline:
    """Kinematic baseline: r_{t+1} = r_t + v_t * dt, v_{t+1} = v_t (zero acceleration)."""

    model_id = "constant-velocity-v1"
    model_name = "Constant-Velocity Kinematic"
    model_version = "1.0.0"
    architecture = "kinematic extrapolation (a = 0)"
    method_label = "reference-numerical"

    def fit(self, X: np.ndarray, y_delta: np.ndarray) -> dict[str, float]:
        return {"trainTimeMs": 0.0, "parameterCount": 0, "serializedBytes": 2}

    def predict_delta(self, X: np.ndarray) -> np.ndarray:
        x_arr = np.asarray(X, dtype=np.float64)
        state = x_arr[:, -19:-1]
        dt = x_arr[:, -1:]
        vel = state[:, 9:18]
        delta = np.zeros_like(state)
        delta[:, 0:9] = vel * dt
        return delta

    def predict_state(self, X: np.ndarray) -> np.ndarray:
        x_arr = np.asarray(X, dtype=np.float64)
        return x_arr[:, -19:-1] + self.predict_delta(x_arr)

    def parameter_count(self) -> int:
        return 0

    def to_dict(self) -> dict[str, Any]:
        return {"modelId": self.model_id, "version": self.model_version, "params": {}}


class RidgeTransitionModel:
    """Baseline 1: L2-regularized Ridge linear state-transition model (pure NumPy).

    Fits W via closed-form normal equations on training-split-standardized features:
      X_std = (X - mu_x) / sigma_x
      y_delta_std = (y_delta - mu_y) / sigma_y
      (X_b^T X_b + alpha * P) W = X_b^T y_delta_std
    where P excludes the bias term from L2 penalty.
    """

    model_id = "ridge-transition-v1"
    model_name = "Ridge Linear State-Transition"
    model_version = "1.0.0"
    architecture = "linear-ridge (closed-form L2 normal equations)"
    method_label = "ml-prediction"

    def __init__(self, alpha: float = 1.0, seed: int = 42) -> None:
        if alpha < 0 or not np.isfinite(alpha):
            raise ValueError(f"alpha must be finite and >= 0, got {alpha}")
        self.alpha = float(alpha)
        self.seed = int(seed)
        self.x_mean: np.ndarray | None = None
        self.x_std: np.ndarray | None = None
        self.y_mean: np.ndarray | None = None
        self.y_std: np.ndarray | None = None
        self.weights: np.ndarray | None = None  # shape (D, 18)
        self.bias: np.ndarray | None = None  # shape (18,)

    def fit(self, X: np.ndarray, y_delta: np.ndarray) -> dict[str, float]:
        t0 = time.perf_counter()
        x_arr = np.asarray(X, dtype=np.float64)
        y_arr = np.asarray(y_delta, dtype=np.float64)
        if x_arr.ndim != 2 or y_arr.ndim != 2 or x_arr.shape[0] != y_arr.shape[0]:
            raise ValueError("Incompatible shapes for X and y_delta")
        if x_arr.shape[0] == 0:
            raise ValueError("Cannot fit RidgeTransitionModel on empty training set")
        if not np.all(np.isfinite(x_arr)) or not np.all(np.isfinite(y_arr)):
            raise ValueError("Training inputs contain non-finite values")

        self.x_mean = x_arr.mean(axis=0)
        raw_x_std = x_arr.std(axis=0)
        self.x_std = np.where(raw_x_std > 1e-8, raw_x_std, 1.0)

        self.y_mean = y_arr.mean(axis=0)
        raw_y_std = y_arr.std(axis=0)
        self.y_std = np.where(raw_y_std > 1e-8, raw_y_std, 1.0)

        x_norm = (x_arr - self.x_mean) / self.x_std
        y_norm = (y_arr - self.y_mean) / self.y_std

        n_samples, n_features = x_norm.shape
        x_aug = np.hstack([x_norm, np.ones((n_samples, 1), dtype=np.float64)])
        reg = np.eye(n_features + 1, dtype=np.float64) * self.alpha
        reg[-1, -1] = 0.0  # do not penalize intercept

        lhs = x_aug.T @ x_aug + reg
        rhs = x_aug.T @ y_norm
        solved = np.linalg.solve(lhs, rhs)
        if not np.all(np.isfinite(solved)):
            raise RuntimeError("Ridge solver produced non-finite weights")

        self.weights = solved[:-1, :]
        self.bias = solved[-1, :]
        train_ms = (time.perf_counter() - t0) * 1000.0
        serialized = json.dumps(self.to_dict()).encode("utf-8")
        return {
            "trainTimeMs": train_ms,
            "parameterCount": self.parameter_count(),
            "serializedBytes": len(serialized),
        }

    def predict_delta(self, X: np.ndarray) -> np.ndarray:
        if self.weights is None or self.bias is None or self.x_mean is None or self.x_std is None or self.y_mean is None or self.y_std is None:
            raise RuntimeError("RidgeTransitionModel must be fitted before predict")
        x_arr = np.asarray(X, dtype=np.float64)
        x_norm = (x_arr - self.x_mean) / self.x_std
        y_norm = x_norm @ self.weights + self.bias
        pred = y_norm * self.y_std + self.y_mean
        if not np.all(np.isfinite(pred)):
            raise RuntimeError("RidgeTransitionModel produced non-finite predictions")
        return pred

    def predict_state(self, X: np.ndarray) -> np.ndarray:
        x_arr = np.asarray(X, dtype=np.float64)
        return x_arr[:, -19:-1] + self.predict_delta(x_arr)

    def parameter_count(self) -> int:
        if self.weights is None or self.bias is None:
            return 0
        return int(self.weights.size + self.bias.size)

    def to_dict(self) -> dict[str, Any]:
        return {
            "modelId": self.model_id,
            "version": self.model_version,
            "alpha": self.alpha,
            "seed": self.seed,
            "xMean": self.x_mean.tolist() if self.x_mean is not None else None,
            "xStd": self.x_std.tolist() if self.x_std is not None else None,
            "yMean": self.y_mean.tolist() if self.y_mean is not None else None,
            "yStd": self.y_std.tolist() if self.y_std is not None else None,
            "weights": self.weights.tolist() if self.weights is not None else None,
            "bias": self.bias.tolist() if self.bias is not None else None,
        }

    @classmethod
    def from_dict(cls, payload: dict[str, Any]) -> RidgeTransitionModel:
        if not isinstance(payload, dict):
            raise ValueError("RidgeTransitionModel payload must be a dict")
        alpha = float(payload["alpha"])
        model = cls(alpha=alpha, seed=int(payload.get("seed", 42)))
        x_mean = np.asarray(payload["xMean"], dtype=np.float64)
        x_std = np.asarray(payload["xStd"], dtype=np.float64)
        y_mean = np.asarray(payload["yMean"], dtype=np.float64)
        y_std = np.asarray(payload["yStd"], dtype=np.float64)
        weights = np.asarray(payload["weights"], dtype=np.float64)
        bias = np.asarray(payload["bias"], dtype=np.float64)

        for name, arr in (
            ("xMean", x_mean),
            ("xStd", x_std),
            ("yMean", y_mean),
            ("yStd", y_std),
            ("weights", weights),
            ("bias", bias),
        ):
            if not np.all(np.isfinite(arr)):
                raise ValueError(f"RidgeTransitionModel.{name} contains non-finite values")
        if x_mean.ndim != 1 or x_std.shape != x_mean.shape:
            raise ValueError("RidgeTransitionModel xMean/xStd must be matching 1D arrays")
        if y_mean.ndim != 1 or y_std.shape != y_mean.shape or bias.shape != y_mean.shape:
            raise ValueError("RidgeTransitionModel yMean/yStd/bias must be matching 1D arrays")
        if weights.shape != (x_mean.shape[0], y_mean.shape[0]):
            raise ValueError(
                f"RidgeTransitionModel weights shape {weights.shape} != ({x_mean.shape[0]}, {y_mean.shape[0]})"
            )
        if not np.all(x_std > 0) or not np.all(y_std > 0):
            raise ValueError("RidgeTransitionModel xStd and yStd must be strictly positive")

        model.x_mean = x_mean
        model.x_std = x_std
        model.y_mean = y_mean
        model.y_std = y_std
        model.weights = weights
        model.bias = bias
        return model
