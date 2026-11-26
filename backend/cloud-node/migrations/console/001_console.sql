-- Horosa console v1. Apply explicitly through the migration tool; no user data is rewritten.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS admin_version bigint NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS membership_revision bigint NOT NULL DEFAULT 0;
ALTER TABLE entitlements ADD COLUMN IF NOT EXISTS admin_version bigint NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS admin_console_sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES accounts(id),
  platform text NOT NULL CHECK (platform IN ('web', 'native')),
  created_at timestamptz NOT NULL,
  access_hash text NOT NULL UNIQUE,
  refresh_hash text NOT NULL UNIQUE,
  previous_access_hash text,
  previous_refresh_hash text,
  access_expires timestamptz NOT NULL,
  refresh_expires timestamptz NOT NULL,
  revoked boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS admin_console_sessions_owner_idx ON admin_console_sessions(user_id);
CREATE INDEX IF NOT EXISTS admin_console_sessions_expiry_idx ON admin_console_sessions(refresh_expires);

CREATE TABLE IF NOT EXISTS admin_membership_grants (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL,
  user_id text NOT NULL REFERENCES accounts(id),
  product_id text NOT NULL REFERENCES products(id),
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked boolean NOT NULL DEFAULT false,
  version bigint NOT NULL DEFAULT 0,
  reason text NOT NULL,
  actor_id text NOT NULL REFERENCES accounts(id),
  CHECK (expires_at > starts_at)
);
CREATE INDEX IF NOT EXISTS admin_membership_grants_owner_plan_idx ON admin_membership_grants(user_id, product_id, expires_at);

CREATE TABLE IF NOT EXISTS admin_audit_events (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL,
  actor_id text NOT NULL,
  action text NOT NULL,
  target_id text NOT NULL,
  reason text NOT NULL,
  request_id text NOT NULL,
  before_json jsonb,
  after_json jsonb
);
CREATE INDEX IF NOT EXISTS admin_audit_events_created_idx ON admin_audit_events(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS admin_audit_events_target_idx ON admin_audit_events(target_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS admin_commands (
  actor_id text NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  created_at timestamptz NOT NULL,
  response_json jsonb,
  PRIMARY KEY(actor_id, idempotency_key)
);
