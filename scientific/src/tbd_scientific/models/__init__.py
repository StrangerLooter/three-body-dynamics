"""Baseline and compact neural models (pure NumPy, no pickle)."""

from .baselines import (
    ConstantVelocityBaseline,
    PersistenceBaseline,
    RidgeTransitionModel,
)
from .sequence_mlp import WindowedSequenceMLP

__all__ = [
    "ConstantVelocityBaseline",
    "PersistenceBaseline",
    "RidgeTransitionModel",
    "WindowedSequenceMLP",
]
