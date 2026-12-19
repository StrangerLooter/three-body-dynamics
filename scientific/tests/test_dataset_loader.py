"""Tests for safe JSON dataset loader, canonical/raw SHA-256 verification, and split integrity."""

from __future__ import annotations

import copy
import json
from pathlib import Path

import pytest

from tbd_scientific.dataset_loader import (
    build_transition_windows,
    canonical_json_dumps,
    compute_dataset_checksum,
    compute_file_sha256,
    load_dataset_json,
    partition_completed_and_failures,
    safe_parse_json_text,
    validate_grouped_split_no_leakage,
    verify_file_sha256,
)
from tbd_scientific.schemas import DatasetPayload

REPO_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_PATH = REPO_ROOT / "docs" / "datasets" / "sample-three-body-v1.json"
EXPECTED_CANONICAL_SHA256 = "23d27dc58caca9108313325029a3c5e8836f6137d9ef1efaaf4212679981672b"


def test_load_sample_dataset_exact_canonical_and_raw_digests() -> None:
    dataset, digests = load_dataset_json(
        SAMPLE_PATH,
        verify_canonical_checksum=True,
        check_split_leakage=True,
    )
    assert dataset.manifest.datasetId == "tbd-sample-reference-v1"
    assert digests["canonicalChecksum"] == EXPECTED_CANONICAL_SHA256
    assert digests["canonicalChecksum"] == dataset.manifest.checksum
    assert digests["fileSha256"] == compute_file_sha256(SAMPLE_PATH)
    assert verify_file_sha256(SAMPLE_PATH, digests["fileSha256"]) is True

    completed, failures = partition_completed_and_failures(dataset)
    assert len(completed) == 7
    assert len(failures) == 1
    assert failures[0].id == "singularity_demo_s999"
    assert failures[0].terminationReason == "singularity"


def test_ecma_canonical_number_formatting_matches_js() -> None:
    assert canonical_json_dumps(-0.0) == "0"
    assert canonical_json_dumps(0.0) == "0"
    assert canonical_json_dumps(1.0) == "1"
    assert canonical_json_dumps(100000.0) == "100000"
    assert canonical_json_dumps(1e-6) == "0.000001"
    assert canonical_json_dumps(1e-7) == "1e-7"
    assert canonical_json_dumps(1e20) == "100000000000000000000"
    assert canonical_json_dumps(1e21) == "1e+21"
    assert canonical_json_dumps({"b": 1, "a": 2}) == '{"a":2,"b":1}'
    # UTF-16 code-unit sort order matches ECMA-262 / RFC 8785 (astral U+10000 precedes BMP U+FFFF)
    assert canonical_json_dumps({"\uffff": 1, "\U00010000": 2}) == '{"\U00010000":2,"\uffff":1}'


def test_rejects_tampered_checksum_and_raw_digest(tmp_path: Path) -> None:
    raw = json.loads(SAMPLE_PATH.read_text(encoding="utf-8"))
    raw["trajectories"][0]["samples"][0]["pos"][0][0] += 0.1
    tampered = tmp_path / "tampered.json"
    tampered.write_text(json.dumps(raw), encoding="utf-8")

    with pytest.raises(ValueError, match="Canonical SHA-256 checksum mismatch"):
        load_dataset_json(tampered, verify_canonical_checksum=True)

    with pytest.raises(ValueError, match="Raw file SHA-256 mismatch"):
        verify_file_sha256(SAMPLE_PATH, "0" * 64)


def test_rejects_forbidden_keys_non_finite_and_oversized_payload() -> None:
    with pytest.raises(ValueError, match="Forbidden prototype-pollution key"):
        safe_parse_json_text('{"__proto__": {"polluted": true}}')
    with pytest.raises(ValueError, match="Forbidden prototype-pollution key"):
        safe_parse_json_text('{"a": {"constructor": {}}}')
    with pytest.raises(ValueError, match="Non-finite JSON constant"):
        safe_parse_json_text('{"val": NaN}')
    with pytest.raises(ValueError, match="Non-finite JSON constant"):
        safe_parse_json_text('{"val": Infinity}')
    with pytest.raises(ValueError, match="exceeds UTF-8 byte limit"):
        safe_parse_json_text('{"x": "1234567890"}', max_bytes=8)


def test_rejects_negative_mass_softening_mismatch_and_non_monotonic_time() -> None:
    base = json.loads(SAMPLE_PATH.read_text(encoding="utf-8"))

    bad_mass = copy.deepcopy(base)
    bad_mass["trajectories"][0]["config"]["masses"][0] = -1.0
    with pytest.raises(Exception, match="strictly positive"):
        DatasetPayload.model_validate(bad_mass)

    bad_soft = copy.deepcopy(base)
    bad_soft["trajectories"][0]["config"]["softeningSq"] = 0.01
    bad_soft["trajectories"][0]["config"]["softeningLength"] = 0.5
    with pytest.raises(Exception, match="softeningLength"):
        DatasetPayload.model_validate(bad_soft)

    bad_time = copy.deepcopy(base)
    bad_time["trajectories"][0]["samples"][2]["t"] = bad_time["trajectories"][0]["samples"][1]["t"]
    with pytest.raises(Exception, match="strictly monotonic"):
        DatasetPayload.model_validate(bad_time)


def test_detects_disjoint_grouped_split_leakage() -> None:
    dataset, _ = load_dataset_json(SAMPLE_PATH, verify_canonical_checksum=True)
    # Force two trajectories sharing familyId into different splits
    mutated = [tr.model_copy(deep=True) for tr in dataset.trajectories]
    assert mutated[0].splitGroup.familyId == mutated[1].splitGroup.familyId
    mutated[1].split = "test"
    with pytest.raises(ValueError, match="Grouped split leakage"):
        validate_grouped_split_no_leakage(mutated)


def test_windows_exclude_failure_trajectories_and_keep_splits_pure() -> None:
    dataset, _ = load_dataset_json(SAMPLE_PATH, verify_canonical_checksum=True)
    windows = build_transition_windows(dataset.trajectories, window_size=3)
    assert windows["X_one"].shape[1] == 19
    assert windows["X_seq"].shape[1] == 3 * 18 + 1
    assert windows["y_state"].shape[1] == 18
    assert windows["y_delta"].shape[1] == 18
    ids = {m["trajectoryId"] for m in windows["meta"]}
    assert "singularity_demo_s999" not in ids
    # 7 completed trajectories: (21-3)+(21-3)+(21-3)+(16-3)+(16-3)+(11-3)+(16-3) = 101
    assert windows["X_one"].shape[0] == 101


def test_no_pickle_imported_anywhere_in_package() -> None:
    pkg_dir = REPO_ROOT / "scientific" / "src" / "tbd_scientific"
    for py_file in pkg_dir.rglob("*.py"):
        src = py_file.read_text(encoding="utf-8")
        assert "import pickle" not in src, f"Forbidden pickle import in {py_file}"
        assert "from pickle" not in src, f"Forbidden pickle import in {py_file}"
        assert "pickle.load" not in src, f"Forbidden pickle usage in {py_file}"
