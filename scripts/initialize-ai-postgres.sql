-- Local AI development database only. These account/session columns match the
-- cloud-node baseline; existing tables and conversations are never replaced.
BEGIN;
CREATE TABLE IF NOT EXISTS accounts (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  email varchar(255) NOT NULL UNIQUE,
  password_hash varchar(255),
  display_name varchar(255),
  role varchar(255),
  status varchar(255)
);
CREATE TABLE IF NOT EXISTS sessions (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  user_id varchar(255),
  access_hash varchar(255) UNIQUE,
  refresh_hash varchar(255) UNIQUE,
  access_expires timestamptz(6),
  refresh_expires timestamptz(6),
  revoked boolean NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);
CREATE TABLE IF NOT EXISTS ai_chat_conversations (
  owner_id text NOT NULL,
  conversation_id text NOT NULL,
  revision bigint NOT NULL CHECK (revision > 0),
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (owner_id, conversation_id)
);
CREATE TABLE IF NOT EXISTS ai_chat_daily_usage (
  quota_day date NOT NULL,
  owner_id varchar(255) NOT NULL,
  request_count integer NOT NULL CHECK (request_count >= 1),
  PRIMARY KEY (quota_day, owner_id)
);
CREATE TABLE IF NOT EXISTS ai_trial_usage (
  scope text NOT NULL CHECK (scope IN ('global', 'device', 'network')),
  subject text NOT NULL,
  request_count integer NOT NULL CHECK (request_count >= 1),
  PRIMARY KEY (scope, subject)
);
CREATE TABLE IF NOT EXISTS auth_rate_usage (
  scope text NOT NULL,
  bucket bigint NOT NULL,
  subject text NOT NULL,
  attempts integer NOT NULL CHECK (attempts >= 1),
  PRIMARY KEY (scope, bucket, subject)
);
COMMIT;
