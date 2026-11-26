-- Up Migration
CREATE TABLE IF NOT EXISTS auth_account_avatars (
  account_id varchar(255) PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'provider' CHECK (mode IN ('provider', 'custom', 'default')),
  custom_image bytea CHECK (octet_length(custom_image) BETWEEN 1 AND 49152),
  provider text CHECK (provider IN ('github', 'google')),
  provider_url text CHECK (octet_length(provider_url) BETWEEN 1 AND 2048),
  CHECK ((mode = 'custom') = (custom_image IS NOT NULL)),
  CHECK ((provider IS NULL) = (provider_url IS NULL))
);

ALTER TABLE auth_oauth_attempts
  ADD COLUMN IF NOT EXISTS avatar_url text CHECK (octet_length(avatar_url) BETWEEN 1 AND 2048);
