-- Up Migration
CREATE TABLE IF NOT EXISTS ai_chat_daily_usage (
  quota_day date NOT NULL,
  owner_id varchar(255) NOT NULL,
  request_count integer NOT NULL CHECK (request_count >= 1),
  PRIMARY KEY (quota_day, owner_id)
);

-- Down Migration
DROP TABLE IF EXISTS ai_chat_daily_usage;
