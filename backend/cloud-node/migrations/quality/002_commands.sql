-- Administrative quality commands and stop confirmations are append-only evidence.
CREATE TABLE quality.commands (
  actor_id text NOT NULL,
  idempotency_key text NOT NULL,
  operation text NOT NULL,
  target_id text NOT NULL,
  request_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  response_json jsonb,
  PRIMARY KEY(actor_id,idempotency_key)
);
CREATE TABLE quality.command_events (
  id uuid PRIMARY KEY,
  actor_id text NOT NULL,
  action text NOT NULL,
  target_id uuid NOT NULL,
  request_id text NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  before_json jsonb,
  after_json jsonb
);
CREATE INDEX quality_command_events_target_idx ON quality.command_events(target_id,created_at DESC,id DESC);
CREATE TABLE quality.stop_confirmations (
  run_id uuid PRIMARY KEY,
  actor_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  request_id text NOT NULL,
  reason text NOT NULL
);
