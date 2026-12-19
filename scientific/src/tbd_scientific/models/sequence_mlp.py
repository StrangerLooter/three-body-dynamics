"""Baseline 2: Compact deterministic windowed sequence MLP (pure NumPy, JSON-only weights).

Uses a fixed lookback window `W` of phase-space states + step size `dt`, predicting
the next-step state increment `delta_state = state_{t+1} - state_t`.
Designed for fast CPU reproducibility with explicit L2 weight decay, bounded epochs,
gradient clipping, finite-value guards, and zero `pickle` serialization.
"""

from __future__ import annotations

import json
import time
from typing import Any

import numpy as np


class WindowedSequenceMLP:
    """Two-layer tanh MLP over flattened state windows with Adam + explicit L2 decay."""

    model_id = "windowed-seq-mlp-v1"
    model_name = "Windowed Sequence MLP"
    model_version = "1.0.0"
    architecture = "windowed-mlp (tanh-tanh-linear, residual delta prediction)"
    method_label = "ml-prediction"

    def __init__(
        self,
        *,
        window_size: int = 3,
        hidden_dim: int = 32,
        epochs: int = 200,
        learning_rate: float = 0.01,
        l2_reg: float = 1e-2,
        seed: int = 42,
        max_grad_norm: float = 5.0,
    ) -> None:
        if window_size < 1:
            raise ValueError("window_size must be >= 1")
        if hidden_dim < 1 or hidden_dim > 256:
            raise ValueError("hidden_dim must be in [1, 256]")
        if epochs < 1 or epochs > 5000:
            raise ValueError("epochs must be in [1, 5000]")
        if learning_rate <= 0 or not np.isfinite(learning_rate):
            raise ValueError("learning_rate must be finite and > 0")
        if l2_reg < 0 or not np.isfinite(l2_reg):
            raise ValueError("l2_reg must be finite and >= 0")

        self.window_size = int(window_size)
        self.hidden_dim = int(hidden_dim)
        self.epochs = int(epochs)
        self.learning_rate = float(learning_rate)
        self.l2_reg = float(l2_reg)
        self.seed = int(seed)
        self.max_grad_norm = float(max_grad_norm)

        self.x_mean: np.ndarray | None = None
        self.x_std: np.ndarray | None = None
        self.y_mean: np.ndarray | None = None
        self.y_std: np.ndarray | None = None

        self.w1: np.ndarray | None = None
        self.b1: np.ndarray | None = None
        self.w2: np.ndarray | None = None
        self.b2: np.ndarray | None = None
        self.w3: np.ndarray | None = None
        self.b3: np.ndarray | None = None
        self.loss_history: list[float] = []

    def _init_params(self, in_dim: int, out_dim: int) -> None:
        rng = np.random.default_rng(self.seed)
        h = self.hidden_dim
        self.w1 = rng.normal(0.0, np.sqrt(1.0 / max(in_dim, 1)), size=(in_dim, h))
        self.b1 = np.zeros(h, dtype=np.float64)
        self.w2 = rng.normal(0.0, np.sqrt(1.0 / max(h, 1)), size=(h, h))
        self.b2 = np.zeros(h, dtype=np.float64)
        self.w3 = rng.normal(0.0, np.sqrt(1.0 / max(h, 1)) * 0.1, size=(h, out_dim))
        self.b3 = np.zeros(out_dim, dtype=np.float64)

    def _forward(self, x_norm: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        assert self.w1 is not None and self.b1 is not None
        assert self.w2 is not None and self.b2 is not None
        assert self.w3 is not None and self.b3 is not None
        h1 = np.tanh(x_norm @ self.w1 + self.b1)
        h2 = np.tanh(h1 @ self.w2 + self.b2)
        y_norm = h2 @ self.w3 + self.b3
        return h1, h2, y_norm

    def fit(self, X: np.ndarray, y_delta: np.ndarray) -> dict[str, float]:
        t0 = time.perf_counter()
        x_arr = np.asarray(X, dtype=np.float64)
        y_arr = np.asarray(y_delta, dtype=np.float64)
        if x_arr.ndim != 2 or y_arr.ndim != 2 or x_arr.shape[0] != y_arr.shape[0]:
            raise ValueError("Incompatible shapes for X and y_delta")
        if x_arr.shape[0] == 0:
            raise ValueError("Cannot fit WindowedSequenceMLP on empty training set")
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

        n_samples, in_dim = x_norm.shape
        out_dim = y_norm.shape[1]
        self._init_params(in_dim, out_dim)

        params = [self.w1, self.b1, self.w2, self.b2, self.w3, self.b3]
        m = [np.zeros_like(p) for p in params]
        v = [np.zeros_like(p) for p in params]
        beta1, beta2, eps = 0.9, 0.999, 1e-8
        self.loss_history = []

        for epoch in range(1, self.epochs + 1):
            h1, h2, pred = self._forward(x_norm)
            err = pred - y_norm
            mse = float(np.mean(err * err))
            l2_penalty = 0.5 * self.l2_reg * float(
                np.sum(self.w1 * self.w1) + np.sum(self.w2 * self.w2) + np.sum(self.w3 * self.w3)
            ) / n_samples
            loss = mse + l2_penalty
            if not np.isfinite(loss):
                raise RuntimeError(f"Non-finite training loss at epoch {epoch}")
            self.loss_history.append(loss)

            d_out = (2.0 / (n_samples * out_dim)) * err
            gw3 = h2.T @ d_out + (self.l2_reg / n_samples) * self.w3
            gb3 = d_out.sum(axis=0)

            d_h2 = (d_out @ self.w3.T) * (1.0 - h2 * h2)
            gw2 = h1.T @ d_h2 + (self.l2_reg / n_samples) * self.w2
            gb2 = d_h2.sum(axis=0)

            d_h1 = (d_h2 @ self.w2.T) * (1.0 - h1 * h1)
            gw1 = x_norm.T @ d_h1 + (self.l2_reg / n_samples) * self.w1
            gb1 = d_h1.sum(axis=0)

            grads = [gw1, gb1, gw2, gb2, gw3, gb3]
            total_norm = float(np.sqrt(sum(float(np.sum(g * g)) for g in grads)))
            if total_norm > self.max_grad_norm:
                scale = self.max_grad_norm / total_norm
                grads = [g * scale for g in grads]

            for idx, (p, g) in enumerate(zip(params, grads)):
                m[idx] = beta1 * m[idx] + (1.0 - beta1) * g
                v[idx] = beta2 * v[idx] + (1.0 - beta2) * (g * g)
                m_hat = m[idx] / (1.0 - beta1**epoch)
                v_hat = v[idx] / (1.0 - beta2**epoch)
                p -= self.learning_rate * m_hat / (np.sqrt(v_hat) + eps)

        train_ms = (time.perf_counter() - t0) * 1000.0
        serialized = json.dumps(self.to_dict()).encode("utf-8")
        return {
            "trainTimeMs": train_ms,
            "finalLoss": self.loss_history[-1] if self.loss_history else float("nan"),
            "initialLoss": self.loss_history[0] if self.loss_history else float("nan"),
            "parameterCount": self.parameter_count(),
            "serializedBytes": len(serialized),
        }

    def predict_delta(self, X: np.ndarray) -> np.ndarray:
        if (
            self.w1 is None
            or self.x_mean is None
            or self.x_std is None
            or self.y_mean is None
            or self.y_std is None
        ):
            raise RuntimeError("WindowedSequenceMLP must be fitted before predict")
        x_arr = np.asarray(X, dtype=np.float64)
        x_norm = (x_arr - self.x_mean) / self.x_std
        _, _, y_norm = self._forward(x_norm)
        pred = y_norm * self.y_std + self.y_mean
        if not np.all(np.isfinite(pred)):
            raise RuntimeError("WindowedSequenceMLP produced non-finite predictions")
        return pred

    def predict_state(self, X: np.ndarray) -> np.ndarray:
        x_arr = np.asarray(X, dtype=np.float64)
        return x_arr[:, -19:-1] + self.predict_delta(x_arr)

    def parameter_count(self) -> int:
        if self.w1 is None or self.b1 is None or self.w2 is None or self.b2 is None or self.w3 is None or self.b3 is None:
            return 0
        return int(
            self.w1.size + self.b1.size + self.w2.size + self.b2.size + self.w3.size + self.b3.size
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "modelId": self.model_id,
            "version": self.model_version,
            "config": {
                "windowSize": self.window_size,
                "hiddenDim": self.hidden_dim,
                "epochs": self.epochs,
                "learningRate": self.learning_rate,
                "l2Reg": self.l2_reg,
                "seed": self.seed,
                "maxGradNorm": self.max_grad_norm,
            },
            "xMean": self.x_mean.tolist() if self.x_mean is not None else None,
            "xStd": self.x_std.tolist() if self.x_std is not None else None,
            "yMean": self.y_mean.tolist() if self.y_mean is not None else None,
            "yStd": self.y_std.tolist() if self.y_std is not None else None,
            "w1": self.w1.tolist() if self.w1 is not None else None,
            "b1": self.b1.tolist() if self.b1 is not None else None,
            "w2": self.w2.tolist() if self.w2 is not None else None,
            "b2": self.b2.tolist() if self.b2 is not None else None,
            "w3": self.w3.tolist() if self.w3 is not None else None,
            "b3": self.b3.tolist() if self.b3 is not None else None,
            "finalLoss": self.loss_history[-1] if self.loss_history else None,
        }

    @classmethod
    def from_dict(cls, payload: dict[str, Any]) -> WindowedSequenceMLP:
        if not isinstance(payload, dict) or not isinstance(payload.get("config"), dict):
            raise ValueError("WindowedSequenceMLP payload must contain a config dict")
        cfg = payload["config"]
        model = cls(
            window_size=int(cfg["windowSize"]),
            hidden_dim=int(cfg["hiddenDim"]),
            epochs=int(cfg["epochs"]),
            learning_rate=float(cfg["learningRate"]),
            l2_reg=float(cfg["l2Reg"]),
            seed=int(cfg["seed"]),
            max_grad_norm=float(cfg.get("maxGradNorm", 5.0)),
        )
        x_mean = np.asarray(payload["xMean"], dtype=np.float64)
        x_std = np.asarray(payload["xStd"], dtype=np.float64)
        y_mean = np.asarray(payload["yMean"], dtype=np.float64)
        y_std = np.asarray(payload["yStd"], dtype=np.float64)
        w1 = np.asarray(payload["w1"], dtype=np.float64)
        b1 = np.asarray(payload["b1"], dtype=np.float64)
        w2 = np.asarray(payload["w2"], dtype=np.float64)
        b2 = np.asarray(payload["b2"], dtype=np.float64)
        w3 = np.asarray(payload["w3"], dtype=np.float64)
        b3 = np.asarray(payload["b3"], dtype=np.float64)

        for name, arr in (
            ("xMean", x_mean),
            ("xStd", x_std),
            ("yMean", y_mean),
            ("yStd", y_std),
            ("w1", w1),
            ("b1", b1),
            ("w2", w2),
            ("b2", b2),
            ("w3", w3),
            ("b3", b3),
        ):
            if not np.all(np.isfinite(arr)):
                raise ValueError(f"WindowedSequenceMLP.{name} contains non-finite values")
        if x_mean.ndim != 1 or x_std.shape != x_mean.shape:
            raise ValueError("WindowedSequenceMLP xMean/xStd must be matching 1D arrays")
        if y_mean.ndim != 1 or y_std.shape != y_mean.shape:
            raise ValueError("WindowedSequenceMLP yMean/yStd must be matching 1D arrays")
        if not np.all(x_std > 0) or not np.all(y_std > 0):
            raise ValueError("WindowedSequenceMLP xStd and yStd must be strictly positive")

        in_dim = x_mean.shape[0]
        h = model.hidden_dim
        out_dim = y_mean.shape[0]
        if w1.shape != (in_dim, h) or b1.shape != (h,):
            raise ValueError("WindowedSequenceMLP w1/b1 shape mismatch")
        if w2.shape != (h, h) or b2.shape != (h,):
            raise ValueError("WindowedSequenceMLP w2/b2 shape mismatch")
        if w3.shape != (h, out_dim) or b3.shape != (out_dim,):
            raise ValueError("WindowedSequenceMLP w3/b3 shape mismatch")

        model.x_mean = x_mean
        model.x_std = x_std
        model.y_mean = y_mean
        model.y_std = y_std
        model.w1 = w1
        model.b1 = b1
        model.w2 = w2
        model.b2 = b2
        model.w3 = w3
        model.b3 = b3
        if payload.get("finalLoss") is not None:
            final_loss = float(payload["finalLoss"])
            if not np.isfinite(final_loss):
                raise ValueError("WindowedSequenceMLP.finalLoss must be finite")
            model.loss_history = [final_loss]
        return model
