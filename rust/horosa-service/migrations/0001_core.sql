-- M3 core storage: archives, version history, tags, profiles and small settings.
-- record_json is the normalized backup-v2 ArchiveRecord; the columns beside it
-- are indexed projections, never a second truth. This keeps result payloads
-- (up to 8 MiB each) from being stored twice.
CREATE TABLE profiles (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  gender        TEXT NOT NULL CHECK (gender IN ('male','female')),
  category      TEXT NOT NULL DEFAULT '',
  birth_date    TEXT NOT NULL CHECK (length(birth_date) = 10),
  birth_time    TEXT NOT NULL CHECK (length(birth_time) = 8),
  zone          TEXT NOT NULL,
  latitude      REAL NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude     REAL NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  city_name     TEXT NOT NULL DEFAULT '',
  is_dst        INTEGER NOT NULL DEFAULT 0 CHECK (is_dst IN (0,1)),
  notes         TEXT NOT NULL DEFAULT '',
  position      INTEGER NOT NULL DEFAULT 0,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  deleted_at    TEXT
) STRICT;
CREATE INDEX profiles_updated_idx ON profiles(updated_at_ms DESC) WHERE deleted_at IS NULL;

CREATE TABLE archives (
  id              TEXT PRIMARY KEY,
  format_version  INTEGER NOT NULL DEFAULT 1 CHECK (format_version = 1),
  record_type     TEXT NOT NULL CHECK (record_type IN ('chart','case')),
  name            TEXT NOT NULL CHECK (length(name) <= 80),
  kind            TEXT NOT NULL CHECK (length(kind) BETWEEN 1 AND 80),
  notes           TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 20000),
  pinned          INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1)),
  group_name      TEXT NOT NULL DEFAULT '' CHECK (length(group_name) <= 60),
  legacy_identity TEXT,
  revision        INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  device_id       TEXT NOT NULL,
  client_save_id  TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  deleted_at      TEXT,
  record_json     TEXT NOT NULL CHECK (json_valid(record_json)),
  CHECK (deleted_at IS NULL OR length(deleted_at) > 0)
) STRICT;
CREATE INDEX archives_list_idx ON archives(pinned DESC, updated_at DESC, id DESC);
CREATE INDEX archives_kind_idx ON archives(kind, updated_at DESC);
CREATE INDEX archives_group_idx ON archives(group_name, updated_at DESC);
CREATE INDEX archives_deleted_idx ON archives(deleted_at, updated_at DESC);
CREATE UNIQUE INDEX archives_client_save_uq
  ON archives(device_id, client_save_id) WHERE client_save_id IS NOT NULL;
CREATE UNIQUE INDEX archives_legacy_identity_uq
  ON archives(legacy_identity) WHERE legacy_identity IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE archive_versions (
  version_id  TEXT PRIMARY KEY,
  record_id   TEXT NOT NULL REFERENCES archives(id) ON DELETE CASCADE,
  seq         INTEGER NOT NULL CHECK (seq >= 1),
  saved_at    TEXT NOT NULL,
  record_json TEXT NOT NULL CHECK (json_valid(record_json)),
  UNIQUE(record_id, seq)
) STRICT;
CREATE INDEX archive_versions_record_idx ON archive_versions(record_id, seq DESC);

CREATE TABLE tags (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL COLLATE NOCASE CHECK (length(name) BETWEEN 1 AND 40),
  color      TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(name)
) STRICT;

CREATE TABLE archive_tags (
  archive_id TEXT NOT NULL REFERENCES archives(id) ON DELETE CASCADE,
  tag_id     TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (archive_id, tag_id)
) STRICT;
CREATE INDEX archive_tags_tag_idx ON archive_tags(tag_id);

CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value_json TEXT NOT NULL CHECK (json_valid(value_json)),
  updated_at TEXT NOT NULL
) STRICT;
