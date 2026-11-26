-- Separate from legacy ai_jobs, which is not in the console migration chain.
-- Composite ownership also prevents associating an analysis with a chat call.
ALTER TABLE ai_calls ADD COLUMN IF NOT EXISTS admission_mode text NOT NULL DEFAULT 'V2';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ai_calls'::regclass AND conname='ai_calls_admission_mode_check') THEN
    ALTER TABLE ai_calls ADD CONSTRAINT ai_calls_admission_mode_check CHECK (
      admission_mode='V2' OR (admission_mode='V1_CHAT' AND operation='chat' AND benefit_id IS NULL)
      OR (admission_mode='V1_ANALYSIS' AND operation='analysis' AND benefit_id IS NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ai_calls'::regclass AND conname='ai_calls_analysis_owner_uq') THEN
    ALTER TABLE ai_calls ADD CONSTRAINT ai_calls_analysis_owner_uq UNIQUE(id,user_id,operation);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS ai_analysis_tasks (
  id text PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 255),
  call_id text NOT NULL UNIQUE,
  user_id varchar(255) NOT NULL,
  operation text NOT NULL DEFAULT 'analysis' CHECK (operation='analysis'),
  status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','RUNNING','SUCCEEDED','FAILED','CANCELLED','UNKNOWN')),
  generation bigint NOT NULL DEFAULT 0 CHECK (generation BETWEEN 0 AND 9007199254740991),
  source_ids_json jsonb NOT NULL CHECK (jsonb_typeof(source_ids_json)='array' AND jsonb_array_length(source_ids_json) BETWEEN 1 AND 4),
  summaries_json jsonb NOT NULL CHECK (jsonb_typeof(summaries_json)='array'),
  question varchar(4000) NOT NULL,
  template varchar(255) NOT NULL,
  prompt_version varchar(255) NOT NULL,
  parent_id text,
  parent_question varchar(4000),
  parent_output varchar(16000),
  output varchar(32000),
  error_code varchar(255),
  created_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  started_at timestamptz(6),
  finished_at timestamptz(6),
  UNIQUE(id,user_id),
  FOREIGN KEY(call_id,user_id,operation) REFERENCES ai_calls(id,user_id,operation)
);
CREATE INDEX IF NOT EXISTS ai_analysis_tasks_owner_created_idx ON ai_analysis_tasks(user_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS ai_analysis_tasks_status_created_idx ON ai_analysis_tasks(status,created_at,id);

-- Keep throttle history for its window even if the user removes a finished job.
CREATE TABLE IF NOT EXISTS ai_analysis_admissions (
  id text PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 255),
  task_id text UNIQUE,
  user_id varchar(255) NOT NULL REFERENCES accounts(id),
  created_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY(task_id,user_id) REFERENCES ai_analysis_tasks(id,user_id) ON DELETE SET NULL (task_id)
);
CREATE INDEX IF NOT EXISTS ai_analysis_admissions_owner_created_idx ON ai_analysis_admissions(user_id,created_at);

-- Created only by the validated activation transaction. Existing enabled
-- installations without this proof cannot use the legacy compatibility path.
CREATE TABLE IF NOT EXISTS ai_legacy_recipient_baseline (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  provider_id text NOT NULL REFERENCES admin_ai_providers(id),
  connection_id text NOT NULL REFERENCES admin_ai_provider_connections(id),
  activation_version bigint NOT NULL CHECK (activation_version > 0),
  preview_digest text NOT NULL CHECK (preview_digest ~ '^[a-f0-9]{64}$'),
  created_at timestamptz(6) NOT NULL DEFAULT clock_timestamp()
);
