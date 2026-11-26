-- Up Migration
CREATE TABLE IF NOT EXISTS auth_rate_usage (
  scope text NOT NULL,
  bucket bigint NOT NULL,
  subject text NOT NULL,
  attempts integer NOT NULL CHECK (attempts >= 1),
  PRIMARY KEY (scope, bucket, subject)
);

-- Down Migration
DROP TABLE IF EXISTS auth_rate_usage;
