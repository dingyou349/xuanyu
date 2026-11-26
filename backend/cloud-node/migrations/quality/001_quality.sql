CREATE SCHEMA IF NOT EXISTS quality;

CREATE TABLE quality.workers (
  id text PRIMARY KEY,
  environment_id text NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  ready boolean NOT NULL,
  reference_version text,
  candidate_version text,
  capabilities jsonb NOT NULL,
  blockers jsonb NOT NULL
);

CREATE TABLE quality.runs (
  id uuid PRIMARY KEY,
  suite_id text NOT NULL,
  suite_name text NOT NULL,
  environment_id text NOT NULL,
  state text NOT NULL CHECK (state IN ('QUEUED','PREFLIGHT','RUNNING','CANCELLING','COMPLETED','CANCELLED','FAILED','BLOCKED')),
  gate text NOT NULL CHECK (gate IN ('PASS','FAIL','INCOMPLETE')),
  manifest jsonb NOT NULL,
  case_ids jsonb NOT NULL,
  actor_id text NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  retry_of uuid REFERENCES quality.runs(id),
  attempt integer NOT NULL DEFAULT 0,
  reference_version text,
  candidate_version text,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  UNIQUE (actor_id, idempotency_key)
);

CREATE INDEX quality_runs_queue_idx ON quality.runs (state, environment_id, created_at);
CREATE TABLE quality.attempts (
  run_id uuid NOT NULL REFERENCES quality.runs(id),
  attempt integer NOT NULL,
  worker_id text NOT NULL,
  fence uuid NOT NULL,
  lease_until timestamptz NOT NULL,
  state text NOT NULL CHECK (state IN ('RUNNING','COMPLETED','CANCELLED','EXPIRED')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  PRIMARY KEY (run_id, attempt)
);

CREATE TABLE quality.artifacts (
  id uuid PRIMARY KEY,
  run_id uuid NOT NULL,
  attempt integer NOT NULL,
  name text NOT NULL,
  media_type text NOT NULL CHECK (media_type = 'application/json'),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 16777216),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (run_id, attempt) REFERENCES quality.attempts(run_id, attempt),
  UNIQUE (run_id, attempt, name)
);

CREATE TABLE quality.case_results (
  run_id uuid NOT NULL,
  attempt integer NOT NULL,
  case_id text NOT NULL,
  label text NOT NULL,
  status text NOT NULL CHECK (status IN ('MATCH','MISMATCH','ERROR','BLOCKED','UNSUPPORTED','SKIPPED','CANCELLED','FLAKY')),
  reason text,
  duration_ms integer NOT NULL CHECK (duration_ms >= 0),
  comparison_profile text NOT NULL,
  artifact_id uuid REFERENCES quality.artifacts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (run_id, attempt) REFERENCES quality.attempts(run_id, attempt),
  PRIMARY KEY (run_id, attempt, case_id)
);
