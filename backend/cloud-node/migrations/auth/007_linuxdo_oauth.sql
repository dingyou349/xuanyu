-- Up Migration
BEGIN;

ALTER TABLE auth_oauth_identities
  DROP CONSTRAINT IF EXISTS auth_oauth_identities_provider_check,
  DROP CONSTRAINT IF EXISTS auth_oauth_identities_provider_subject_check,
  ADD CONSTRAINT auth_oauth_identities_provider_check CHECK (provider IN ('github', 'google', 'discord', 'qq', 'linuxdo')),
  ADD CONSTRAINT auth_oauth_identities_provider_subject_check CHECK (
    (provider IN ('github', 'linuxdo') AND provider_subject ~ '^[1-9][0-9]{0,15}$') OR
    (provider = 'google' AND provider_subject COLLATE "C" ~ '^[!-~]{1,255}$') OR
    (provider = 'discord' AND provider_subject COLLATE "C" ~ '^[1-9][0-9]{0,19}$'
      AND (length(provider_subject) < 20 OR provider_subject COLLATE "C" <= '18446744073709551615')) OR
    (provider = 'qq' AND provider_subject COLLATE "C" ~ '^[A-F0-9]{32}$')
  );

ALTER TABLE auth_oauth_attempts
  DROP CONSTRAINT IF EXISTS auth_oauth_attempts_provider_check,
  DROP CONSTRAINT IF EXISTS auth_oauth_attempts_provider_subject_check,
  ADD CONSTRAINT auth_oauth_attempts_provider_check CHECK (provider IN ('github', 'google', 'discord', 'qq', 'linuxdo')),
  ADD CONSTRAINT auth_oauth_attempts_provider_subject_check CHECK (
    (provider IN ('github', 'linuxdo') AND provider_subject ~ '^[1-9][0-9]{0,15}$') OR
    (provider = 'google' AND provider_subject COLLATE "C" ~ '^[!-~]{1,255}$') OR
    (provider = 'discord' AND provider_subject COLLATE "C" ~ '^[1-9][0-9]{0,19}$'
      AND (length(provider_subject) < 20 OR provider_subject COLLATE "C" <= '18446744073709551615')) OR
    (provider = 'qq' AND provider_subject COLLATE "C" ~ '^[A-F0-9]{32}$')
  );

ALTER TABLE auth_account_avatars
  DROP CONSTRAINT IF EXISTS auth_account_avatars_provider_check,
  ADD CONSTRAINT auth_account_avatars_provider_check CHECK (provider IN ('github', 'google', 'discord', 'qq', 'linuxdo'));

COMMIT;
