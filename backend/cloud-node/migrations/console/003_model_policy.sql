-- Opt-in management policy. The default row preserves legacy AI behavior.
CREATE TABLE IF NOT EXISTS admin_ai_model_policy (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  mode text NOT NULL CHECK (mode IN ('legacy','managed','paused')),
  version bigint NOT NULL DEFAULT 0,
  allowed_models jsonb NOT NULL DEFAULT '[]'::jsonb,
  default_model text,
  config_identity text
);
INSERT INTO admin_ai_model_policy(singleton,mode) VALUES(true,'legacy') ON CONFLICT(singleton) DO NOTHING;
CREATE TABLE IF NOT EXISTS admin_ai_model_snapshot (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision text NOT NULL,
  config_identity text NOT NULL,
  provider_label text NOT NULL,
  models jsonb NOT NULL,
  fetched_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_ai_model_lease (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  lease_id text,
  lease_until timestamptz,
  last_attempt_at timestamptz
);
INSERT INTO admin_ai_model_lease(singleton) VALUES(true) ON CONFLICT(singleton) DO NOTHING;
