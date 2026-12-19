"""Safe JSON dataset loader, digest verifiers, and leak-free window builder.

Security policy:
- Zero `pickle` usage.
- UTF-8 byte cap enforced before parsing.
- Rejects forbidden prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
- Rejects NaN/Infinity tokens strictly (`parse_constant`).
- Verifies either exact ECMA-262 canonical JSON SHA-256 digest (matching JS
  `src/features/experiments/schemas/experimentSchema.js`) or raw-file UTF-8 SHA-256.
"""

from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path
from typing import Any

import numpy as np

from .schemas import (
    FORBIDDEN_KEYS,
    MAX_DATASET_IMPORT_BYTES,
    DatasetPayload,
    TrajectoryRecord,
)


def _reject_non_finite_constant(token: str) -> Any:
    raise ValueError(f"Non-finite JSON constant rejected: {token}")


def _object_pairs_guard(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    obj: dict[str, Any] = {}
    for key, value in pairs:
        if key in FORBIDDEN_KEYS:
            raise ValueError(f"Forbidden prototype-pollution key detected: {key!r}")
        obj[key] = value
    return obj


def safe_parse_json_text(text: str, max_bytes: int = MAX_DATASET_IMPORT_BYTES) -> Any:
    """Safely parse a UTF-8 JSON string enforcing byte limits and rejecting bad keys/tokens."""
    if not isinstance(text, str) or not text.strip():
        raise ValueError("Dataset JSON must be a non-empty string")
    raw_bytes = text.encode("utf-8")
    if len(raw_bytes) > max_bytes:
        raise ValueError(f"Dataset JSON exceeds UTF-8 byte limit ({len(raw_bytes)} > {max_bytes})")
    return json.loads(
        text,
        parse_constant=_reject_non_finite_constant,
        object_pairs_hook=_object_pairs_guard,
    )


def _ecma_number_to_string(value: float | int) -> str:
    """Format a finite IEEE-754 double identically to ECMA-262 Number.prototype.toString(10)."""
    if isinstance(value, bool):
        raise ValueError("Boolean passed to _ecma_number_to_string")
    fval = float(value)
    if not math.isfinite(fval):
        raise ValueError(f"Cannot canonically serialize non-finite number: {value!r}")
    if fval == 0.0:
        return "0"

    sign = "-" if fval < 0 else ""
    abs_val = abs(fval)

    # Python repr(float) emits the shortest round-trip decimal representation (David Gay dtoa),
    # matching V8/ECMA-262 digit generation. We normalize only the exponent cutoff rules:
    # fixed notation iff -6 <= exp < 21, exponential notation otherwise.
    s = repr(abs_val).lower()
    if "e" in s:
        mantissa_str, exp_str = s.split("e")
        exp = int(exp_str)
    else:
        mantissa_str = s
        exp = 0

    if "." in mantissa_str:
        int_part, frac_part = mantissa_str.split(".")
        digits = (int_part + frac_part).lstrip("0")
        # Recompute exact base-10 exponent from unshifted mantissa
        if int_part != "0":
            exp += len(int_part) - 1
        else:
            leading_zeros = len(frac_part) - len(frac_part.lstrip("0"))
            exp -= leading_zeros + 1
    else:
        digits = mantissa_str.lstrip("0")
        exp += len(digits) - 1

    digits = digits.rstrip("0")
    k = len(digits)
    n = exp + 1  # ECMA-262 parameter: value = digits * 10^(n - k)

    if k <= n <= 21:
        return f"{sign}{digits}{'0' * (n - k)}"
    if 0 < n <= 21:
        return f"{sign}{digits[:n]}.{digits[n:]}"
    if -6 < n <= 0:
        return f"{sign}0.{'0' * (-n)}{digits}"
    if k == 1:
        e_sign = "+" if (n - 1) >= 0 else "-"
        return f"{sign}{digits}e{e_sign}{abs(n - 1)}"
    e_sign = "+" if (n - 1) >= 0 else "-"
    return f"{sign}{digits[0]}.{digits[1:]}e{e_sign}{abs(n - 1)}"


def canonical_json_dumps(value: Any) -> str:
    """Deterministic canonical JSON matching JS `canonicalJsonStringify`."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return _ecma_number_to_string(value)
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, list):
        return "[" + ",".join(canonical_json_dumps(item) for item in value) + "]"
    if isinstance(value, dict):
        items = []
        # Match ECMA-262 / JS Array.prototype.sort() UTF-16 code-unit key order (RFC 8785)
        for k in sorted(value.keys(), key=lambda key: key.encode("utf-16-be")):
            items.append(f"{json.dumps(k, ensure_ascii=False)}:{canonical_json_dumps(value[k])}")
        return "{" + ",".join(items) + "}"
    raise ValueError(f"Unsupported value type in canonical_json_dumps: {type(value).__name__}")


def compute_dataset_checksum(raw_dataset: dict[str, Any]) -> str:
    """Compute canonical SHA-256 checksum matching JS `computeDatasetChecksum`."""
    if not isinstance(raw_dataset, dict):
        raise ValueError("raw_dataset must be a dict")
    manifest_copy = dict(raw_dataset.get("manifest") or {})
    manifest_copy.pop("checksum", None)
    manifest_copy.pop("checksumAlgorithm", None)
    payload = {
        "schemaVersion": raw_dataset.get("schemaVersion"),
        "manifest": manifest_copy,
        "trajectories": raw_dataset.get("trajectories"),
    }
    canonical = canonical_json_dumps(payload)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def compute_file_sha256(path: str | Path) -> str:
    """Compute lowercase hex SHA-256 of raw UTF-8 file bytes."""
    file_path = Path(path)
    return hashlib.sha256(file_path.read_bytes()).hexdigest()


def verify_file_sha256(path: str | Path, expected_hex: str) -> bool:
    """Verify raw file bytes match an expected lowercase 64-char SHA-256 digest."""
    if not isinstance(expected_hex, str) or len(expected_hex) != 64:
        raise ValueError("expected_hex must be a 64-character lowercase SHA-256 hex digest")
    actual = compute_file_sha256(path)
    if actual != expected_hex.lower():
        raise ValueError(f"Raw file SHA-256 mismatch: expected {expected_hex}, got {actual}")
    return True


def validate_grouped_split_no_leakage(
    trajectories: list[TrajectoryRecord],
    fields: tuple[str, ...] = ("familyId", "regimeId", "seed"),
) -> None:
    """Disjoint union-find leakage check matching JS `assertNoSplitLeakage` (mode='disjoint')."""
    parent: list[int] = list(range(len(trajectories)))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    seen_tokens: dict[tuple[str, Any], int] = {}
    for idx, tr in enumerate(trajectories):
        for fld in fields:
            val = getattr(tr.splitGroup, fld)
            tok = (fld, val)
            if tok in seen_tokens:
                union(idx, seen_tokens[tok])
            else:
                seen_tokens[tok] = idx

    cluster_splits: dict[int, set[str]] = {}
    for idx, tr in enumerate(trajectories):
        root = find(idx)
        cluster_splits.setdefault(root, set()).add(tr.split)

    leaking = {k: sorted(v) for k, v in cluster_splits.items() if len(v) > 1}
    if leaking:
        raise ValueError(f"Grouped split leakage detected across disjoint clusters: {leaking}")


def load_dataset_json(
    path: str | Path,
    *,
    verify_canonical_checksum: bool = True,
    expected_file_sha256: str | None = None,
    check_split_leakage: bool = True,
    max_bytes: int = MAX_DATASET_IMPORT_BYTES,
) -> tuple[DatasetPayload, dict[str, str]]:
    """Safely load, validate, and digest-verify a Three-Body Dynamics v1.0.0 JSON dataset.

    Returns `(validated_dataset, digests)` where `digests` records both
    `canonicalChecksum` and `fileSha256`.
    """
    file_path = Path(path)
    raw_bytes = file_path.read_bytes()
    if len(raw_bytes) > max_bytes:
        raise ValueError(f"Dataset file exceeds UTF-8 byte limit ({len(raw_bytes)} > {max_bytes})")

    file_sha256 = hashlib.sha256(raw_bytes).hexdigest()
    if expected_file_sha256 is not None:
        if file_sha256 != expected_file_sha256.lower():
            raise ValueError(
                f"Raw file SHA-256 mismatch: expected {expected_file_sha256}, got {file_sha256}"
            )

    text = raw_bytes.decode("utf-8")
    raw_obj = safe_parse_json_text(text, max_bytes=max_bytes)
    if not isinstance(raw_obj, dict):
        raise ValueError("Dataset root must be a JSON object")

    dataset = DatasetPayload.model_validate(raw_obj)

    canonical_checksum = compute_dataset_checksum(raw_obj)
    if verify_canonical_checksum and canonical_checksum != dataset.manifest.checksum:
        raise ValueError(
            f"Canonical SHA-256 checksum mismatch: expected {dataset.manifest.checksum}, computed {canonical_checksum}"
        )

    if check_split_leakage:
        validate_grouped_split_no_leakage(dataset.trajectories)

    return dataset, {
        "canonicalChecksum": canonical_checksum,
        "fileSha256": file_sha256,
        "datasetBytesUtf8": str(len(raw_bytes)),
    }


def partition_completed_and_failures(
    dataset: DatasetPayload,
) -> tuple[list[TrajectoryRecord], list[TrajectoryRecord]]:
    """Explicitly separate completed reference trajectories from labeled failure trajectories."""
    completed: list[TrajectoryRecord] = []
    failures: list[TrajectoryRecord] = []
    for tr in dataset.trajectories:
        if tr.terminationReason == "completed":
            completed.append(tr)
        else:
            failures.append(tr)
    return completed, failures


def trajectory_to_nondim_arrays(tr: TrajectoryRecord) -> dict[str, np.ndarray]:
    """Convert a completed trajectory into nondimensionalized float64 NumPy arrays.

    Scaling uses the trajectory's recorded `characteristicScales` (`L*`, `T*`, `V* = L*/T*`).
    Shape conventions:
      - `t`: (S,) in units of T*
      - `state`: (S, 18) = [pos_0..2 (9), vel_0..2 (9)]
      - `pos`: (S, 3, 3)
      - `vel`: (S, 3, 3)
      - `dt`: (S - 1,)
    """
    cs = tr.config.characteristicScales
    l_star = cs.LStar
    t_star = cs.TStar
    v_star = cs.VStar

    n = len(tr.samples)
    t_arr = np.empty(n, dtype=np.float64)
    pos_arr = np.empty((n, 3, 3), dtype=np.float64)
    vel_arr = np.empty((n, 3, 3), dtype=np.float64)
    for i, s in enumerate(tr.samples):
        t_arr[i] = s.t / t_star
        pos_arr[i] = np.asarray(s.pos, dtype=np.float64) / l_star
        vel_arr[i] = np.asarray(s.vel, dtype=np.float64) / v_star

    state_arr = np.concatenate([pos_arr.reshape(n, 9), vel_arr.reshape(n, 9)], axis=1)
    dt_arr = np.diff(t_arr) if n > 1 else np.empty(0, dtype=np.float64)
    return {
        "t": t_arr,
        "pos": pos_arr,
        "vel": vel_arr,
        "state": state_arr,
        "dt": dt_arr,
    }


def build_transition_windows(
    trajectories: list[TrajectoryRecord],
    window_size: int = 3,
) -> dict[str, Any]:
    """Build leak-free within-trajectory sliding windows for one-step prediction.

    Returns dict with:
      - `X_one`: (M, 19) = [state_t (18), dt_t (1)] for single-step models
      - `X_seq`: (M, window_size * 18 + 1) = [state_{t-W+1..t}, dt_t] for sequence MLP
      - `y_state`: (M, 18) target state at t + dt_t (nondimensional)
      - `y_delta`: (M, 18) target delta = y_state - state_t
      - `meta`: list of dicts referencing trajectory id, split, regimeId, sample index
    """
    if window_size < 1:
        raise ValueError("window_size must be >= 1")

    x_one_list: list[np.ndarray] = []
    x_seq_list: list[np.ndarray] = []
    y_state_list: list[np.ndarray] = []
    y_delta_list: list[np.ndarray] = []
    meta: list[dict[str, Any]] = []

    for tr in trajectories:
        if tr.terminationReason != "completed":
            continue
        arr = trajectory_to_nondim_arrays(tr)
        states = arr["state"]
        dts = arr["dt"]
        n = states.shape[0]
        if n <= window_size:
            continue
        for idx in range(window_size - 1, n - 1):
            dt_val = np.array([dts[idx]], dtype=np.float64)
            cur = states[idx]
            nxt = states[idx + 1]
            seq_flat = states[idx - window_size + 1 : idx + 1].reshape(-1)
            x_one_list.append(np.concatenate([cur, dt_val]))
            x_seq_list.append(np.concatenate([seq_flat, dt_val]))
            y_state_list.append(nxt)
            y_delta_list.append(nxt - cur)
            meta.append(
                {
                    "trajectoryId": tr.id,
                    "split": tr.split,
                    "regimeId": tr.splitGroup.regimeId,
                    "stepIndex": idx,
                    "dtNondim": float(dts[idx]),
                }
            )

    if not x_one_list:
        return {
            "X_one": np.empty((0, 19), dtype=np.float64),
            "X_seq": np.empty((0, window_size * 18 + 1), dtype=np.float64),
            "y_state": np.empty((0, 18), dtype=np.float64),
            "y_delta": np.empty((0, 18), dtype=np.float64),
            "meta": [],
        }

    return {
        "X_one": np.vstack(x_one_list),
        "X_seq": np.vstack(x_seq_list),
        "y_state": np.vstack(y_state_list),
        "y_delta": np.vstack(y_delta_list),
        "meta": meta,
    }
