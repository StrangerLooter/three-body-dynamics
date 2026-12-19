"""Pydantic v2 contracts matching src/features/experiments/schemas/experimentSchema.js (v1.0.0)."""

from __future__ import annotations

import math
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

DATASET_SCHEMA_VERSION = "1.0.0"
SOFTENING_CONVENTION = "plummer_epsilon_squared"
EXPECTED_BODY_COUNT = 3

MAX_DATASET_IMPORT_BYTES = 10 * 1024 * 1024  # 10 MB UTF-8 cap
MAX_TRAJECTORIES_PER_DATASET = 1000
MAX_SAMPLES_PER_TRAJECTORY = 50000
MAX_TOTAL_SAMPLES = 250000

FORBIDDEN_KEYS = frozenset({"__proto__", "constructor", "prototype"})

UnitKey = Literal["normalized", "astronomical"]
StepPolicy = Literal["fixed_unscaled", "adaptive_dopri45", "adaptive_rk4_sd"]
IntegratorName = Literal[
    "euler",
    "verlet",
    "leapfrog",
    "rk4",
    "yoshida4",
    "dopri45",
    "stepDoubling",
]
SplitName = Literal["train", "val", "test", "ood", "unassigned"]
TerminationReason = Literal[
    "completed",
    "singularity",
    "non_finite",
    "adaptive_failure",
    "escape",
    "collision",
    "cancelled",
]
MethodLabel = Literal[
    "reference-numerical",
    "ml-prediction",
    "quantum-simulation",
    "quantum-inspired",
    "quantum-hardware",
]

STEP_POLICY_INTEGRATORS: dict[str, tuple[str, ...]] = {
    "fixed_unscaled": ("euler", "verlet", "leapfrog", "rk4", "yoshida4"),
    "adaptive_dopri45": ("dopri45",),
    "adaptive_rk4_sd": ("stepDoubling",),
}


def _check_finite_number(value: float, name: str) -> float:
    if not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value):
        raise ValueError(f"{name} must be a finite number, got {value!r}")
    return float(value)


def _check_vec3(vec: Any, name: str) -> list[float]:
    if not isinstance(vec, list) or len(vec) != 3:
        raise ValueError(f"{name} must be a 3-element list")
    return [_check_finite_number(v, f"{name}[{i}]") for i, v in enumerate(vec)]


def _check_body_vectors(mat: Any, name: str) -> list[list[float]]:
    if not isinstance(mat, list) or len(mat) != EXPECTED_BODY_COUNT:
        raise ValueError(f"{name} must contain exactly {EXPECTED_BODY_COUNT} vectors")
    return [_check_vec3(v, f"{name}[{i}]") for i, v in enumerate(mat)]


class _StrictBase(BaseModel):
    model_config = ConfigDict(extra="allow", arbitrary_types_allowed=False)


class CharacteristicScales(_StrictBase):
    unitKey: UnitKey
    G: float
    MStar: float
    LStar: float
    TStar: float
    VStar: float
    EStar: float

    @field_validator("G", "MStar", "LStar", "TStar", "VStar", "EStar")
    @classmethod
    def _positive_finite(cls, v: float, info: Any) -> float:
        val = _check_finite_number(v, info.field_name)
        if val <= 0:
            raise ValueError(f"{info.field_name} must be > 0, got {val}")
        return val


class ExperimentConfig(_StrictBase):
    presetKey: str = "custom"
    unitKey: UnitKey
    masses: list[float]
    G: float
    softeningConvention: Literal["plummer_epsilon_squared"]
    softeningSq: float
    softeningLength: float
    stepPolicy: StepPolicy
    integrator: IntegratorName
    dt: float
    duration: float
    sampleEvery: float
    seed: int
    characteristicScales: CharacteristicScales
    sampleMode: Literal["exact_step", "dense_hermite"] | None = None
    dtMin: float | None = None
    dtMax: float | None = None
    rtol: float | None = None
    atolPosition: float | None = None
    atolVelocity: float | None = None

    @field_validator("masses")
    @classmethod
    def _validate_masses(cls, v: list[float]) -> list[float]:
        if len(v) != EXPECTED_BODY_COUNT:
            raise ValueError(f"masses must have length {EXPECTED_BODY_COUNT}")
        out = []
        for i, m in enumerate(v):
            mf = _check_finite_number(m, f"masses[{i}]")
            if mf <= 0:
                raise ValueError(f"masses[{i}] must be strictly positive, got {mf}")
            out.append(mf)
        return out

    @field_validator("G", "dt", "duration", "sampleEvery")
    @classmethod
    def _validate_positive(cls, v: float, info: Any) -> float:
        val = _check_finite_number(v, info.field_name)
        if val <= 0:
            raise ValueError(f"{info.field_name} must be > 0")
        return val

    @field_validator("softeningSq", "softeningLength")
    @classmethod
    def _validate_non_negative(cls, v: float, info: Any) -> float:
        val = _check_finite_number(v, info.field_name)
        if val < 0:
            raise ValueError(f"{info.field_name} must be >= 0")
        return val

    @model_validator(mode="after")
    def _cross_check(self) -> ExperimentConfig:
        expected_len = math.sqrt(self.softeningSq)
        if abs(self.softeningLength - expected_len) > 1e-12:
            raise ValueError(
                f"softeningLength ({self.softeningLength}) != sqrt(softeningSq) ({expected_len})"
            )
        allowed = STEP_POLICY_INTEGRATORS[self.stepPolicy]
        if self.integrator not in allowed:
            raise ValueError(
                f"stepPolicy {self.stepPolicy!r} is incompatible with integrator {self.integrator!r}"
            )
        if self.sampleMode == "dense_hermite" and self.stepPolicy != "adaptive_dopri45":
            raise ValueError("dense_hermite sampleMode requires adaptive_dopri45")
        if self.stepPolicy in ("adaptive_dopri45", "adaptive_rk4_sd"):
            for fld in ("dtMin", "dtMax", "atolPosition", "atolVelocity"):
                val = getattr(self, fld)
                if val is None or not math.isfinite(val) or val <= 0:
                    raise ValueError(f"{fld} must be positive finite for {self.stepPolicy}")
            if self.rtol is None or not math.isfinite(self.rtol) or self.rtol < 0:
                raise ValueError(f"rtol must be non-negative finite for {self.stepPolicy}")
            if self.dtMin > self.dtMax:
                raise ValueError("dtMin cannot exceed dtMax")
        return self


class PhaseSpaceState(_StrictBase):
    pos: list[list[float]]
    vel: list[list[float]]

    @field_validator("pos", "vel")
    @classmethod
    def _validate_vectors(cls, v: Any, info: Any) -> list[list[float]]:
        return _check_body_vectors(v, info.field_name)


class SampleDiagnostics(_StrictBase):
    KE: float
    PE: float
    Etot: float
    d01: float
    d02: float
    d12: float
    P: list[float]
    L: list[float]
    com: list[float]

    @field_validator("KE", "PE", "Etot", "d01", "d02", "d12")
    @classmethod
    def _finite_scalar(cls, v: float, info: Any) -> float:
        val = _check_finite_number(v, info.field_name)
        if info.field_name in ("KE", "d01", "d02", "d12") and val < 0:
            raise ValueError(f"{info.field_name} cannot be negative, got {val}")
        return val

    @field_validator("P", "L", "com")
    @classmethod
    def _finite_vec(cls, v: Any, info: Any) -> list[float]:
        return _check_vec3(v, info.field_name)


class TrajectorySample(_StrictBase):
    t: float
    pos: list[list[float]]
    vel: list[list[float]]
    acc: list[list[float]]
    diagnostics: SampleDiagnostics

    @field_validator("t")
    @classmethod
    def _non_negative_time(cls, v: float) -> float:
        val = _check_finite_number(v, "t")
        if val < 0:
            raise ValueError(f"sample time must be >= 0, got {val}")
        return val

    @field_validator("pos", "vel", "acc")
    @classmethod
    def _validate_mat(cls, v: Any, info: Any) -> list[list[float]]:
        return _check_body_vectors(v, info.field_name)


class DriftSummary(_StrictBase):
    sampleCount: int = Field(ge=0)
    initialEnergy: float | None = None
    finalEnergy: float | None = None
    maxAbsRelEnergyError: float | None = 0.0
    finalRelEnergyError: float | None = 0.0
    maxMomentumDrift: float | None = 0.0
    maxAngularMomentumDrift: float | None = 0.0
    maxComDrift: float | None = 0.0
    minPairDistance: float | None = None
    maxPairDistance: float | None = None


class SplitGroup(_StrictBase):
    familyId: str = Field(min_length=1, max_length=128)
    regimeId: str = Field(min_length=1, max_length=128)
    seed: int


class Provenance(_StrictBase):
    source: str = Field(min_length=1, max_length=512)
    modelScope: str = Field(min_length=1, max_length=512)
    generatorVersion: str = Field(min_length=1, max_length=64)
    methodLabel: MethodLabel
    verificationStatus: str = Field(min_length=1, max_length=64)


class TrajectoryRecord(_StrictBase):
    id: str = Field(min_length=1, max_length=128)
    split: SplitName
    splitGroup: SplitGroup
    config: ExperimentConfig
    provenance: Provenance
    initialState: dict[str, Any]
    finalState: PhaseSpaceState | None = None
    terminationReason: TerminationReason
    samples: list[TrajectorySample]
    driftSummary: DriftSummary | None = None

    @model_validator(mode="after")
    def _validate_trajectory(self) -> TrajectoryRecord:
        if len(self.samples) > MAX_SAMPLES_PER_TRAJECTORY:
            raise ValueError(
                f"samples length {len(self.samples)} exceeds cap {MAX_SAMPLES_PER_TRAJECTORY}"
            )
        if self.terminationReason != "non_finite":
            PhaseSpaceState.model_validate(self.initialState)
        if self.terminationReason == "completed" and len(self.samples) == 0:
            raise ValueError(f"completed trajectory {self.id!r} must contain at least one sample")
        prev_t = -math.inf
        for idx, sample in enumerate(self.samples):
            if sample.t <= prev_t:
                raise ValueError(
                    f"trajectory {self.id!r} samples[{idx}].t ({sample.t}) is not strictly monotonic (> {prev_t})"
                )
            prev_t = sample.t
        return self


class DatasetManifest(_StrictBase):
    datasetId: str = Field(min_length=1, max_length=128)
    schemaVersion: Literal["1.0.0"]
    generatorVersion: str = Field(min_length=1, max_length=64)
    softeningConvention: Literal["plummer_epsilon_squared"]
    methodLabel: MethodLabel = "reference-numerical"
    trajectoryCount: int = Field(ge=0)
    totalSamples: int = Field(ge=0)
    checksumAlgorithm: Literal["SHA-256"] = "SHA-256"
    checksum: str = Field(pattern=r"^[a-f0-9]{64}$")
    splitMetadata: dict[str, Any] | None = None


class DatasetPayload(_StrictBase):
    schemaVersion: Literal["1.0.0"]
    manifest: DatasetManifest
    trajectories: list[TrajectoryRecord]

    @model_validator(mode="after")
    def _validate_counts(self) -> DatasetPayload:
        if len(self.trajectories) > MAX_TRAJECTORIES_PER_DATASET:
            raise ValueError("trajectory count exceeds dataset limit")
        seen_ids: set[str] = set()
        total_samples = 0
        for tr in self.trajectories:
            if tr.id in seen_ids:
                raise ValueError(f"duplicate trajectory id: {tr.id!r}")
            seen_ids.add(tr.id)
            total_samples += len(tr.samples)
        if total_samples > MAX_TOTAL_SAMPLES:
            raise ValueError("total sample count exceeds dataset limit")
        if self.manifest.trajectoryCount != len(self.trajectories):
            raise ValueError(
                f"manifest.trajectoryCount ({self.manifest.trajectoryCount}) != actual ({len(self.trajectories)})"
            )
        if self.manifest.totalSamples != total_samples:
            raise ValueError(
                f"manifest.totalSamples ({self.manifest.totalSamples}) != actual ({total_samples})"
            )
        return self
