-- Up Migration
CREATE TABLE IF NOT EXISTS ai_trial_usage (
  scope text NOT NULL CHECK (scope IN ('global', 'device', 'network')),
  subject text NOT NULL,
  request_count integer NOT NULL CHECK (request_count >= 1),
  PRIMARY KEY (scope, subject)
);

-- Down Migration
DROP TABLE IF EXISTS ai_trial_usage;
