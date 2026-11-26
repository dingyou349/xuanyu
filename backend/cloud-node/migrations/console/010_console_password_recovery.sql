-- Migration 009 can adopt existing compatible checks with custom names.
DO $migration$
DECLARE
  challenges regclass := 'admin_console_email_challenges'::regclass;
  old_definition text;
  old_name name;
  removed integer;
BEGIN
  FOREACH old_definition IN ARRAY ARRAY[
    $check$CHECK ((purpose = ANY (ARRAY['login'::text, 'enroll'::text])))$check$,
    $check$CHECK (((console_session_id IS NULL) = (purpose = 'login'::text)))$check$
  ] LOOP
    removed := 0;
    FOR old_name IN SELECT conname FROM pg_constraint WHERE conrelid = challenges AND contype = 'c'
      AND pg_get_constraintdef(oid) = old_definition LOOP
      EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', challenges, old_name);
      removed := removed + 1;
    END LOOP;
    IF removed = 0 THEN RAISE EXCEPTION 'Unexpected console email challenge checks'; END IF;
  END LOOP;
END
$migration$;

ALTER TABLE admin_console_email_challenges
  ADD CONSTRAINT admin_console_email_challenges_purpose_check CHECK (purpose IN ('login', 'enroll', 'reset')),
  ADD CONSTRAINT admin_console_email_challenges_session_check CHECK ((console_session_id IS NOT NULL) = (purpose = 'enroll'));

CREATE TABLE admin_console_password_recovery_grants (
  user_id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  email text NOT NULL,
  account_version bigint NOT NULL,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '2 hours')
);
