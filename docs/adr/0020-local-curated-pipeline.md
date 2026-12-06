# ADR 0020 Local curated media pipeline

Accepted 2026-12-06.

The curated pipeline starts with the zero-host operator workflow in the media specification. It stores sources, license reviews, processing state and results inside an operator-owned directory. SQLite transactions serialize byte quotas and same-revision deduplication. The pinned Node release provides SQLite without adding another database or network service. This uses the Node SQLite release candidate API for the local tool only.

Use a distinct child process with the pinned Sharp and libvips distribution to decode operator-provided JPEG, PNG and WebP. The process receives bounded bytes through stdin, inherits no environment credentials, and runs with limited parallelism and a wall timeout. A native decoder still runs with the operator's OS permissions. This design does not establish a hosted sandbox for arbitrary user uploads.

Create a fixed sRGB portrait master and a thumbnail, drop source metadata, and hash the actual encoded variants. The six shared grid profiles use centered subcrops of the same master with exact cell proportions. Each stores a deterministic nonzero seed, shared generator and replay versions, minimum single-swap cost, and bounded texture estimates. The estimates are uncalibrated for live ranked selection. A crop or rights change requires a new asset revision. Existing official definitions preserve their original catalog revision.

A prepared bundle requires an approved, current rights record, a completed job and matching output hashes. The tool only writes the local candidate. Country eligibility, CDN upload, catalog publication and archival belong to P08-004. Private sharing and ads remain gated by their existing approvals. The rollback is to stop running the CLI while retaining the private offline work directory.
