"""Three-Body Dynamics isolated scientific research package (Phase 2)."""

__version__ = "0.2.0"

from .dataset_loader import (
    canonical_json_dumps,
    compute_dataset_checksum,
    compute_file_sha256,
    load_dataset_json,
    validate_grouped_split_no_leakage,
    verify_file_sha256,
)
from .schemas import (
    DATASET_SCHEMA_VERSION,
    SOFTENING_CONVENTION,
    DatasetPayload,
    TrajectoryRecord,
)

__all__ = [
    "DATASET_SCHEMA_VERSION",
    "SOFTENING_CONVENTION",
    "DatasetPayload",
    "TrajectoryRecord",
    "canonical_json_dumps",
    "compute_dataset_checksum",
    "compute_file_sha256",
    "load_dataset_json",
    "validate_grouped_split_no_leakage",
    "verify_file_sha256",
]
