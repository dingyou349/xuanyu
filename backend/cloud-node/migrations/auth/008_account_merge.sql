BEGIN;

ALTER TABLE accounts ALTER COLUMN email DROP NOT NULL;

CREATE TABLE IF NOT EXISTS auth_account_merges (
  source_account_id varchar(255) PRIMARY KEY REFERENCES accounts(id),
  primary_account_id varchar(255) NOT NULL REFERENCES accounts(id),
  archive_count integer NOT NULL CHECK (archive_count >= 0),
  merged_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (source_account_id <> primary_account_id)
);

CREATE OR REPLACE FUNCTION lock_cloud_archive_owner() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  owner_status varchar(255);
BEGIN
  SELECT status INTO owner_status FROM accounts WHERE id=NEW.user_id FOR SHARE;
  IF owner_status = 'DISABLED' AND EXISTS (SELECT 1 FROM auth_account_merges WHERE source_account_id=NEW.user_id) THEN
    RAISE EXCEPTION 'Cloud archive owner has been merged' USING ERRCODE='23514', CONSTRAINT='cloud_archive_owner_not_merged';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS lock_cloud_archive_owner ON saved_charts;
CREATE TRIGGER lock_cloud_archive_owner
BEFORE INSERT OR UPDATE OF user_id ON saved_charts FOR EACH ROW EXECUTE FUNCTION lock_cloud_archive_owner();

CREATE OR REPLACE FUNCTION keep_merged_accounts_closed() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'DISABLED' AND NEW.status IS DISTINCT FROM OLD.status
      AND EXISTS (SELECT 1 FROM auth_account_merges WHERE source_account_id=OLD.id) THEN
    RAISE EXCEPTION 'Merged account status cannot be changed' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS keep_merged_accounts_closed ON accounts;
CREATE TRIGGER keep_merged_accounts_closed
BEFORE UPDATE OF status ON accounts FOR EACH ROW EXECUTE FUNCTION keep_merged_accounts_closed();

COMMIT;
