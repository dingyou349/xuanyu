-- Provider credentials are authenticated ciphertext. The registry starts disabled;
-- migration alone never changes the existing production AI configuration.
CREATE TABLE IF NOT EXISTS admin_ai_providers (
  id text PRIMARY KEY,
  name text NOT NULL,
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE TABLE IF NOT EXISTS admin_ai_provider_connections (
  id text PRIMARY KEY,
  provider_id text NOT NULL REFERENCES admin_ai_providers(id),
  revision bigint NOT NULL CHECK (revision > 0),
  display_name text NOT NULL,
  base_url text NOT NULL,
  token_field text NOT NULL CHECK (token_field IN ('max_tokens','max_completion_tokens')),
  timeout_ms integer NOT NULL CHECK (timeout_ms BETWEEN 1 AND 60000),
  encryption_key_id text NOT NULL,
  nonce text NOT NULL,
  ciphertext text NOT NULL,
  tag text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_id,revision)
);
CREATE TABLE IF NOT EXISTS admin_ai_provider_policies (
  id text PRIMARY KEY,
  connection_id text NOT NULL REFERENCES admin_ai_provider_connections(id),
  revision bigint NOT NULL CHECK (revision > 0),
  allowed_models jsonb NOT NULL CHECK (jsonb_typeof(allowed_models)='array'),
  default_model text,
  model_settings jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(model_settings)='object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(connection_id,revision)
);
CREATE TABLE IF NOT EXISTS admin_ai_provider_snapshots (
  id text PRIMARY KEY,
  connection_id text NOT NULL REFERENCES admin_ai_provider_connections(id),
  models jsonb NOT NULL CHECK (jsonb_typeof(models)='array'),
  fetched_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > fetched_at)
);
CREATE TABLE IF NOT EXISTS admin_ai_provider_leases (
  connection_id text PRIMARY KEY REFERENCES admin_ai_provider_connections(id),
  lease_id text,
  lease_until timestamptz,
  last_attempt_at timestamptz
);
CREATE TABLE IF NOT EXISTS admin_ai_provider_registry (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  generation bigint NOT NULL DEFAULT 0 CHECK (generation >= 0),
  active_connection_id text REFERENCES admin_ai_provider_connections(id),
  active_policy_id text REFERENCES admin_ai_provider_policies(id),
  active_snapshot_id text REFERENCES admin_ai_provider_snapshots(id),
  CHECK (NOT enabled OR (active_connection_id IS NOT NULL AND active_policy_id IS NOT NULL))
);
INSERT INTO admin_ai_provider_registry(singleton) VALUES(true) ON CONFLICT(singleton) DO NOTHING;
