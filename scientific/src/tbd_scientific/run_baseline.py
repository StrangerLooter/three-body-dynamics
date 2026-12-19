"""CLI entry point to reproduce docs/benchmarks/phase2-neural-baseline.json."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .dataset_loader import load_dataset_json
from .evaluation import run_phase2_evaluation


def main() -> None:
    repo_root = Path(__file__).resolve().parents[3]
    default_dataset = repo_root / "docs" / "datasets" / "sample-three-body-v1.json"
    default_output = repo_root / "docs" / "benchmarks" / "phase2-neural-baseline.json"

    parser = argparse.ArgumentParser(description="Run Phase 2 Neural Lab baseline evaluation.")
    parser.add_argument("--dataset", type=Path, default=default_dataset)
    parser.add_argument("--output", type=Path, default=default_output)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--epochs", type=int, default=200)
    args = parser.parse_args()

    dataset, digests = load_dataset_json(
        args.dataset,
        verify_canonical_checksum=True,
        check_split_leakage=True,
    )
    report = run_phase2_evaluation(
        dataset,
        digests,
        window_size=3,
        ridge_alpha=1.0,
        mlp_hidden_dim=32,
        mlp_epochs=args.epochs,
        mlp_learning_rate=0.01,
        mlp_l2_reg=1e-2,
        seed=args.seed,
        rollout_horizon=3,
    )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    print(f"Wrote {args.output}")
    print(f"Dataset canonical SHA-256: {digests['canonicalChecksum']}")
    print(f"Dataset file SHA-256:      {digests['fileSha256']}")
    for m in report["models"]:
        test_m = m["metrics"]["test"]
        ood_m = m["metrics"]["ood"]
        print(
            f"  [{m['methodLabel']}] {m['id']}: "
            f"test posRMSE={test_m['positionRmse']:.3e}, ood posRMSE={ood_m['positionRmse']:.3e}, "
            f"test max|dE|={test_m['energyDriftMax']:.3e}"
        )


if __name__ == "__main__":
    main()
