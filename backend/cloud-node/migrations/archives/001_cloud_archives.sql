-- Up Migration
-- Existing installs may only have the account, order and AI tables. Use the
-- established chart schema and leave any previously archived charts in place.
CREATE TABLE IF NOT EXISTS saved_charts (
  id varchar(255) NOT NULL PRIMARY KEY,
  created_at timestamptz(6),
  user_id varchar(255),
  name varchar(255),
  kind varchar(255),
  calculation_format varchar(255),
  core_version varchar(255),
  calculated_at timestamptz(6),
  calculated_at_text varchar(40),
  record_type varchar(255),
  notes varchar(40000),
  settings_json json,
  client_save_id varchar(36),
  payload_hash varchar(64),
  revision bigint,
  updated_at timestamptz(6),
  params_json json,
  result_json json,
  CONSTRAINT saved_chart_user_operation UNIQUE (user_id, client_save_id)
);

-- This name also matches the index backing the historical unique constraint.
CREATE UNIQUE INDEX IF NOT EXISTS saved_chart_user_operation ON saved_charts (user_id, client_save_id);
CREATE INDEX IF NOT EXISTS saved_charts_owner_updated_idx ON saved_charts (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS saved_charts_owner_created_idx ON saved_charts (user_id, created_at DESC, id DESC);

-- Down Migration
-- Keep archive tables and indexes when rolling the application back.
SELECT 1;
