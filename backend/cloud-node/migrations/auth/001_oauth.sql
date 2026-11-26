-- Up Migration
CREATE TABLE IF NOT EXISTS auth_oauth_identities (
  provider text NOT NULL CHECK (provider = 'github'),
  provider_subject text NOT NULL CHECK (provider_subject ~ '^[1-9][0-9]{0,15}$'),
  account_id varchar(255) NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (provider, provider_subject),
  UNIQUE (provider, account_id)
);

CREATE TABLE IF NOT EXISTS auth_oauth_attempts (
  id uuid PRIMARY KEY,
  state_hash text NOT NULL UNIQUE CHECK (state_hash ~ '^[a-f0-9]{64}$'),
  initiator_challenge text NOT NULL CHECK (initiator_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  provider_verifier text CHECK (provider_verifier ~ '^[A-Za-z0-9_-]{43}$'),
  completion_hash text CHECK (completion_hash ~ '^[a-f0-9]{64}$'),
  intent text NOT NULL CHECK (intent IN ('login', 'link')),
  status text NOT NULL CHECK (status IN ('waiting', 'exchanging', 'ready', 'admitting', 'cancelled', 'failed', 'used')),
  account_id varchar(255) REFERENCES accounts(id) ON DELETE CASCADE,
  password_fingerprint text CHECK (password_fingerprint ~ '^[a-f0-9]{64}$'),
  provider_subject text CHECK (provider_subject ~ '^[1-9][0-9]{0,15}$'),
  verified_email varchar(254),
  display_name varchar(40),
  expires_at timestamptz NOT NULL,
  CHECK ((status = 'waiting') = (provider_verifier IS NOT NULL)),
  CHECK ((intent = 'link' AND status <> 'used') = (account_id IS NOT NULL)),
  CHECK ((account_id IS NULL) = (password_fingerprint IS NULL)),
  CHECK ((status IN ('ready', 'admitting')) = (provider_subject IS NOT NULL)),
  CHECK ((provider_subject IS NULL) = (completion_hash IS NULL)),
  CHECK ((provider_subject IS NULL) = (display_name IS NULL)),
  CHECK (provider_subject IS NOT NULL OR verified_email IS NULL)
);

CREATE INDEX IF NOT EXISTS auth_oauth_attempts_expiry_idx ON auth_oauth_attempts (expires_at);
