"""Verify the committed Phase 2 benchmark JSON report satisfies contract & integrity checks."""

from __future__ import annotations

import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
REPORT_PATH = REPO_ROOT / "docs" / "benchmarks" / "phase2-neural-baseline.json"
SAMPLE_MANIFEST_PATH = REPO_ROOT / "docs" / "datasets" / "sample-three-body-v1.manifest.json"


def test_committed_phase2_report_contract_and_checksum_alignment() -> None:
    assert REPORT_PATH.exists(), f"Missing generated report: {REPORT_PATH}"
    raw_text = REPORT_PATH.read_text(encoding="utf-8")
    # Ensure strict JSON without NaN/Infinity
    def _reject(tok: str) -> None:
        raise ValueError(f"Non-finite token in report: {tok}")

    report = json.loads(raw_text, parse_constant=_reject)
    manifest = json.loads(SAMPLE_MANIFEST_PATH.read_text(encoding="utf-8"))

    assert report["schemaVersion"] == "1.0.0"
    assert report["dataset"]["canonicalChecksum"] == manifest["checksum"]
    assert report["dataset"]["datasetId"] == manifest["datasetId"]
    assert report["dataset"]["excludedFailureCount"] == 1
    assert report["scientificClaims"]["mlReplacesReferenceSolver"] is False
    assert report["scientificClaims"]["generalizationProven"] is False
    assert len(report["limitations"]) >= 3

    for model in report["models"]:
        assert model["methodLabel"] in {"reference-numerical", "ml-prediction"}
        for split_name in ("train", "val", "test", "ood"):
            sm = model["metrics"][split_name]
            assert sm["windowCount"] > 0
            assert sm["positionRmse"] >= 0.0
            assert sm["velocityRmse"] >= 0.0
            assert sm["energyDriftMax"] >= 0.0
            assert sm["angularMomentumDriftMax"] >= 0.0
