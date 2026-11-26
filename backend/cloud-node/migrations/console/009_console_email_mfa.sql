CREATE TABLE IF NOT EXISTS admin_console_email_factors (
  user_id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  email text NOT NULL,
  verified_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_console_email_challenges (
  user_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('login', 'enroll')),
  id uuid NOT NULL UNIQUE,
  email text NOT NULL,
  account_version bigint NOT NULL,
  platform text NOT NULL CHECK (platform IN ('web', 'native')),
  console_session_id text,
  code_hash text CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  failures integer NOT NULL DEFAULT 0 CHECK (failures BETWEEN 0 AND 5),
  sent_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > sent_at),
  PRIMARY KEY (user_id, purpose),
  CHECK ((console_session_id IS NULL) = (purpose = 'login'))
);
