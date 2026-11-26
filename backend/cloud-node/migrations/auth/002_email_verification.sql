-- Up Migration
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS email_credential_reset_at timestamptz;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS email_auth_family varchar(255);

CREATE TABLE IF NOT EXISTS auth_email_challenges (
  purpose text NOT NULL CHECK (purpose IN ('login', 'register', 'reset', 'verify')),
  email_key text NOT NULL CHECK (email_key ~ '^[a-f0-9]{64}$'),
  id uuid NOT NULL,
  account_id varchar(255) REFERENCES accounts(id) ON DELETE CASCADE,
  session_family varchar(255),
  code_hash text CHECK (code_hash ~ '^[a-f0-9]{64}$'),
  failures smallint NOT NULL DEFAULT 0 CHECK (failures BETWEEN 0 AND 5),
  sent_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (purpose, email_key)
);

CREATE INDEX IF NOT EXISTS auth_email_challenges_expiry_idx ON auth_email_challenges(expires_at);
