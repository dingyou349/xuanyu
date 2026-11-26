# XuanShi immutable data bundle

`public_data.sqlite`, `editorial.sqlite` and `china.geo.json` are unchanged copies
of the prepared reference tree's `astropy/astrostudy/xuanshi/data` files. Exact
source paths, byte lengths and SHA-256 values are in `source-manifest.json`.
The two databases are stored through Git LFS; restore LFS objects before building
or deploying. Do not use a pointer file as a database.

These are application resources, not user archives. Queries open static,
checkpointed snapshots with SQLite read-only/immutable options and never write,
checkpoint or delete files. A nonempty WAL makes a snapshot unavailable. Set
`HOROSA_XUANSHI_DATA_DIR` to this directory when deploying a standalone service;
an explicit override is authoritative and never falls back to another dataset.

The source project is distributed under AGPL-3.0 and preserves separate notices
for third-party material. The snapshot does not supply a separate per-database
or per-entry rights statement. This provenance record does not assign a new
license to quoted texts, translations, editorial material or geographic data.
Keep the upstream attribution and source notices with redistribution.

OpenCC's unmodified search dictionaries and Apache-2.0 license are retained at
`../../src/xuanshi/opencc/`. Native packages and standalone service packages carry
that license and source notice separately.
