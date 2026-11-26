-- Up Migration
ALTER TABLE auth_oauth_identities
  DROP CONSTRAINT IF EXISTS auth_oauth_identities_provider_check,
  DROP CONSTRAINT IF EXISTS auth_oauth_identities_provider_subject_check,
  ADD CONSTRAINT auth_oauth_identities_provider_check CHECK (provider IN ('github', 'google')),
  ADD CONSTRAINT auth_oauth_identities_provider_subject_check CHECK (
    (provider = 'github' AND provider_subject ~ '^[1-9][0-9]{0,15}$') OR
    (provider = 'google' AND provider_subject COLLATE "C" ~ '^[!-~]{1,255}$')
  );

ALTER TABLE auth_oauth_attempts
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'github',
  DROP CONSTRAINT IF EXISTS auth_oauth_attempts_provider_check,
  DROP CONSTRAINT IF EXISTS auth_oauth_attempts_provider_subject_check,
  ADD CONSTRAINT auth_oauth_attempts_provider_check CHECK (provider IN ('github', 'google')),
  ADD CONSTRAINT auth_oauth_attempts_provider_subject_check CHECK (
    (provider = 'github' AND provider_subject ~ '^[1-9][0-9]{0,15}$') OR
    (provider = 'google' AND provider_subject COLLATE "C" ~ '^[!-~]{1,255}$')
  );
