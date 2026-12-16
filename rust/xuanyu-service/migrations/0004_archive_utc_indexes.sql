-- Rust reindexes these columns with the same precision as subsequent writes.
-- The marker remains until all rows have been normalized in one transaction.
INSERT INTO settings(key, value_json, updated_at)
SELECT 'archive_utc_reindex_pending', 'true', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM archives);
