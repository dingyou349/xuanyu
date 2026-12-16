CREATE TABLE bazi_pattern_records (
  id TEXT PRIMARY KEY NOT NULL,
  record_json TEXT NOT NULL CHECK (json_valid(record_json) AND json_type(record_json) = 'object')
) STRICT;
