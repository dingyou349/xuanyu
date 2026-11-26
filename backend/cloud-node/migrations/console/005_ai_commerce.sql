-- Additive only. An absent product/order/grant side row means legacy MEMBERSHIP
-- with no AI snapshot. Never infer benefits from legacy orders or memberships.
-- All timestamps preserve PostgreSQL microseconds; no existing row is rewritten.
CREATE OR REPLACE FUNCTION ai_commerce_valid_rule(rule jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE entry record; daily numeric; units numeric;
BEGIN
  IF rule IS NULL OR jsonb_typeof(rule) <> 'object' OR
     NOT (rule ? 'dailyUnits' AND rule ? 'modelUnits') OR
     (rule - 'dailyUnits' - 'modelUnits') <> '{}'::jsonb OR
     jsonb_typeof(rule->'dailyUnits') <> 'number' OR jsonb_typeof(rule->'modelUnits') <> 'object' OR
     rule->'modelUnits' = '{}'::jsonb THEN RETURN false; END IF;
  daily := (rule->>'dailyUnits')::numeric;
  IF daily < 1 OR daily > 9007199254740991 OR trunc(daily) <> daily THEN RETURN false; END IF;
  FOR entry IN SELECT key,value FROM jsonb_each(rule->'modelUnits') LOOP
    IF length(btrim(entry.key)) = 0 OR jsonb_typeof(entry.value) <> 'number' THEN RETURN false; END IF;
    units := entry.value::numeric;
    IF units < 1 OR units > daily OR trunc(units) <> units THEN RETURN false; END IF;
  END LOOP;
  RETURN true;
END $$;

-- Composite identities bind new snapshots to the existing business truth.
-- Adding these keys changes no source row or nullable legacy column. Each key
-- includes the existing primary key, so even inconsistent legacy data remains
-- untouched while new AI references must match its actual owner and product.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'purchase_orders'::regclass AND conname = 'ai_commerce_order_identity') THEN
    ALTER TABLE purchase_orders ADD CONSTRAINT ai_commerce_order_identity UNIQUE(id,user_id,product_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'admin_membership_grants'::regclass AND conname = 'ai_commerce_grant_identity') THEN
    ALTER TABLE admin_membership_grants ADD CONSTRAINT ai_commerce_grant_identity UNIQUE(id,user_id,product_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'entitlements'::regclass AND conname = 'ai_commerce_entitlement_identity') THEN
    ALTER TABLE entitlements ADD CONSTRAINT ai_commerce_entitlement_identity UNIQUE(id,order_id,user_id,product_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION ai_commerce_reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'AI commerce history is immutable' USING ERRCODE = '23514';
END $$;

CREATE TABLE IF NOT EXISTS ai_commerce_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  version bigint NOT NULL DEFAULT 0 CHECK (version BETWEEN 0 AND 9007199254740991),
  paused boolean NOT NULL DEFAULT false,
  free_model_ids jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(free_model_ids) = 'array'),
  free_daily_limit integer NOT NULL DEFAULT 10 CHECK (free_daily_limit >= 0),
  global_daily_limit integer NOT NULL DEFAULT 200 CHECK (global_daily_limit >= 0),
  updated_at timestamptz(6) NOT NULL DEFAULT now()
);
INSERT INTO ai_commerce_state(singleton) VALUES(true) ON CONFLICT(singleton) DO NOTHING;

-- Stable public IDs are never deleted or reused. Live heads point to immutable versions.
CREATE TABLE IF NOT EXISTS ai_platform_models (
  id text PRIMARY KEY CHECK (length(btrim(id)) > 0),
  created_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ai_platform_model_versions (
  model_id text NOT NULL REFERENCES ai_platform_models(id),
  version bigint NOT NULL CHECK (version BETWEEN 1 AND 9007199254740991),
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  enabled boolean NOT NULL,
  supports_chat boolean NOT NULL DEFAULT false,
  supports_analysis boolean NOT NULL DEFAULT false,
  max_output_tokens integer NOT NULL CHECK (max_output_tokens > 0),
  description text NOT NULL DEFAULT '',
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  PRIMARY KEY(model_id,version),
  CHECK (supports_chat OR supports_analysis)
);
CREATE TABLE IF NOT EXISTS ai_route_versions (
  id text PRIMARY KEY,
  model_id text NOT NULL,
  model_version bigint NOT NULL,
  version bigint NOT NULL CHECK (version BETWEEN 1 AND 9007199254740991),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  FOREIGN KEY(model_id,model_version) REFERENCES ai_platform_model_versions(model_id,version),
  UNIQUE(model_id,version), UNIQUE(id,model_id)
);
CREATE TABLE IF NOT EXISTS ai_model_heads (
  model_id text PRIMARY KEY REFERENCES ai_platform_models(id),
  route_id text NOT NULL,
  version bigint NOT NULL DEFAULT 0 CHECK (version BETWEEN 0 AND 9007199254740991),
  FOREIGN KEY(route_id,model_id) REFERENCES ai_route_versions(id,model_id)
);
CREATE TABLE IF NOT EXISTS ai_route_mappings (
  id text PRIMARY KEY,
  route_id text NOT NULL REFERENCES ai_route_versions(id),
  connection_id text NOT NULL REFERENCES admin_ai_provider_connections(id),
  upstream_model_id text NOT NULL CHECK (length(btrim(upstream_model_id)) > 0),
  enabled boolean NOT NULL,
  priority integer NOT NULL,
  weight integer NOT NULL CHECK (weight > 0),
  parameters jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(parameters) = 'object'),
  supports_stream_usage boolean NOT NULL DEFAULT false,
  UNIQUE(route_id,connection_id,upstream_model_id), UNIQUE(id,route_id)
);
CREATE TABLE IF NOT EXISTS ai_channel_price_versions (
  id text PRIMARY KEY,
  mapping_id text NOT NULL REFERENCES ai_route_mappings(id),
  version bigint NOT NULL CHECK (version BETWEEN 1 AND 9007199254740991),
  effective_at timestamptz(6) NOT NULL,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  input_per_million numeric(24,12) CHECK (input_per_million >= 0 AND input_per_million < 'Infinity'::numeric),
  output_per_million numeric(24,12) CHECK (output_per_million >= 0 AND output_per_million < 'Infinity'::numeric),
  cached_input_included boolean,
  source text NOT NULL CHECK (length(btrim(source)) > 0),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  UNIQUE(mapping_id,version), UNIQUE(mapping_id,effective_at), UNIQUE(id,mapping_id)
);

CREATE TABLE IF NOT EXISTS ai_product_rule_versions (
  product_id varchar(255) NOT NULL REFERENCES products(id),
  version bigint NOT NULL CHECK (version BETWEEN 1 AND 9007199254740991),
  product_type text NOT NULL CHECK (product_type IN ('MEMBERSHIP','AI_ONLY')),
  rule_json jsonb CHECK (rule_json IS NULL OR ai_commerce_valid_rule(rule_json)),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  PRIMARY KEY(product_id,version),
  CHECK (product_type <> 'AI_ONLY' OR rule_json IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS ai_product_rules (
  product_id varchar(255) PRIMARY KEY REFERENCES products(id),
  rule_version bigint NOT NULL,
  FOREIGN KEY(product_id,rule_version) REFERENCES ai_product_rule_versions(product_id,version)
);
CREATE TABLE IF NOT EXISTS ai_order_snapshots (
  order_id varchar(255) PRIMARY KEY,
  user_id varchar(255) NOT NULL REFERENCES accounts(id),
  product_id varchar(255) NOT NULL REFERENCES products(id),
  rule_version bigint,
  product_type text NOT NULL CHECK (product_type IN ('MEMBERSHIP','AI_ONLY')),
  product_name text NOT NULL,
  amount_fen integer NOT NULL CHECK (amount_fen > 0),
  duration_days integer NOT NULL CHECK (duration_days > 0),
  rule_json jsonb CHECK (rule_json IS NULL OR ai_commerce_valid_rule(rule_json)),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  FOREIGN KEY(order_id,user_id,product_id) REFERENCES purchase_orders(id,user_id,product_id),
  FOREIGN KEY(product_id,rule_version) REFERENCES ai_product_rule_versions(product_id,version),
  CHECK (rule_json IS NULL OR rule_version IS NOT NULL),
  CHECK (product_type <> 'AI_ONLY' OR rule_json IS NOT NULL),
  UNIQUE(order_id,user_id,product_id)
);
CREATE TABLE IF NOT EXISTS ai_grant_snapshots (
  grant_id text PRIMARY KEY,
  user_id varchar(255) NOT NULL REFERENCES accounts(id),
  product_id varchar(255) NOT NULL REFERENCES products(id),
  rule_version bigint,
  product_type text NOT NULL CHECK (product_type IN ('MEMBERSHIP','AI_ONLY')),
  product_name text NOT NULL,
  duration_days integer NOT NULL CHECK (duration_days > 0),
  rule_json jsonb CHECK (rule_json IS NULL OR ai_commerce_valid_rule(rule_json)),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  FOREIGN KEY(grant_id,user_id,product_id) REFERENCES admin_membership_grants(id,user_id,product_id),
  FOREIGN KEY(product_id,rule_version) REFERENCES ai_product_rule_versions(product_id,version),
  CHECK (rule_json IS NULL OR rule_version IS NOT NULL),
  CHECK (product_type <> 'AI_ONLY' OR rule_json IS NOT NULL),
  UNIQUE(grant_id,user_id,product_id)
);
-- This association grants no independent membership: validity/revocation remains
-- in the existing entitlement or manual-grant row. Order and grant are disjoint.
CREATE TABLE IF NOT EXISTS ai_benefits (
  id text PRIMARY KEY,
  user_id varchar(255) NOT NULL REFERENCES accounts(id),
  product_id varchar(255) NOT NULL REFERENCES products(id),
  entitlement_id varchar(255) UNIQUE,
  order_id varchar(255) UNIQUE,
  grant_id text UNIQUE,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  FOREIGN KEY(entitlement_id,order_id,user_id,product_id) REFERENCES entitlements(id,order_id,user_id,product_id),
  FOREIGN KEY(order_id,user_id,product_id) REFERENCES ai_order_snapshots(order_id,user_id,product_id),
  FOREIGN KEY(grant_id,user_id,product_id) REFERENCES ai_grant_snapshots(grant_id,user_id,product_id),
  CHECK ((entitlement_id IS NOT NULL AND order_id IS NOT NULL AND grant_id IS NULL) OR
         (entitlement_id IS NULL AND order_id IS NULL AND grant_id IS NOT NULL)),
  UNIQUE(id,user_id)
);
CREATE TABLE IF NOT EXISTS ai_order_commands (
  user_id varchar(255) NOT NULL REFERENCES accounts(id),
  operation text NOT NULL CHECK (length(btrim(operation)) > 0),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 200),
  request_digest text NOT NULL CHECK (request_digest ~ '^[a-f0-9]{64}$'),
  product_id varchar(255) NOT NULL REFERENCES products(id),
  order_id varchar(255) NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  FOREIGN KEY(order_id,user_id,product_id) REFERENCES ai_order_snapshots(order_id,user_id,product_id),
  PRIMARY KEY(user_id,operation,idempotency_key)
);
CREATE TABLE IF NOT EXISTS ai_benefit_daily_buckets (
  benefit_id text NOT NULL REFERENCES ai_benefits(id),
  quota_day date NOT NULL,
  daily_units bigint NOT NULL CHECK (daily_units BETWEEN 1 AND 9007199254740991),
  reserved_units bigint NOT NULL DEFAULT 0 CHECK (reserved_units >= 0),
  settled_units bigint NOT NULL DEFAULT 0 CHECK (settled_units >= 0),
  PRIMARY KEY(benefit_id,quota_day),
  CHECK (reserved_units <= daily_units AND settled_units <= daily_units - reserved_units)
);
CREATE TABLE IF NOT EXISTS ai_calls (
  id text PRIMARY KEY,
  user_id varchar(255) NOT NULL REFERENCES accounts(id),
  operation text NOT NULL CHECK (operation IN ('chat','analysis')),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 200),
  request_digest text NOT NULL CHECK (request_digest ~ '^[a-f0-9]{64}$'),
  model_id text NOT NULL REFERENCES ai_platform_models(id),
  route_id text NOT NULL,
  mapping_id text,
  price_version_id text,
  benefit_id text,
  quota_day date NOT NULL,
  units bigint NOT NULL CHECK (units BETWEEN 1 AND 9007199254740991),
  state text NOT NULL CHECK (state IN ('RESERVED','DISPATCHED','SETTLED','RELEASED','UNKNOWN')),
  global_counted boolean NOT NULL DEFAULT true,
  free_counted boolean NOT NULL,
  lease_owner text,
  lease_generation bigint NOT NULL DEFAULT 0 CHECK (lease_generation BETWEEN 0 AND 9007199254740991),
  lease_until timestamptz(6),
  dispatched_at timestamptz(6),
  output_started_at timestamptz(6),
  finalized_at timestamptz(6),
  input_tokens bigint CHECK (input_tokens BETWEEN 0 AND 9007199254740991),
  output_tokens bigint CHECK (output_tokens BETWEEN 0 AND 9007199254740991),
  cached_input_tokens bigint CHECK (cached_input_tokens >= 0 AND cached_input_tokens <= input_tokens),
  usage_source text,
  estimated_cost numeric(30,12) CHECK (estimated_cost >= 0 AND estimated_cost < 'Infinity'::numeric),
  cost_currency text CHECK (cost_currency ~ '^[A-Z]{3}$'),
  error_category text,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  FOREIGN KEY(route_id,model_id) REFERENCES ai_route_versions(id,model_id),
  FOREIGN KEY(mapping_id,route_id) REFERENCES ai_route_mappings(id,route_id),
  FOREIGN KEY(price_version_id,mapping_id) REFERENCES ai_channel_price_versions(id,mapping_id),
  FOREIGN KEY(benefit_id,user_id) REFERENCES ai_benefits(id,user_id),
  FOREIGN KEY(benefit_id,quota_day) REFERENCES ai_benefit_daily_buckets(benefit_id,quota_day),
  UNIQUE(user_id,operation,idempotency_key),
  CHECK (benefit_id IS NOT NULL OR units = 1),
  CHECK (NOT free_counted OR benefit_id IS NULL),
  CHECK (price_version_id IS NULL OR mapping_id IS NOT NULL),
  CHECK (state NOT IN ('DISPATCHED','SETTLED') OR dispatched_at IS NOT NULL),
  CHECK (dispatched_at IS NULL OR mapping_id IS NOT NULL),
  CHECK (output_started_at IS NULL OR dispatched_at IS NOT NULL),
  CHECK (cached_input_tokens IS NULL OR input_tokens IS NOT NULL),
  CHECK (estimated_cost IS NULL OR (input_tokens IS NOT NULL AND output_tokens IS NOT NULL AND price_version_id IS NOT NULL AND cost_currency IS NOT NULL)),
  CHECK ((lease_owner IS NULL) = (lease_until IS NULL))
);
CREATE INDEX IF NOT EXISTS ai_calls_owner_created_idx ON ai_calls(user_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS ai_calls_state_lease_idx ON ai_calls(state,lease_until);
CREATE TABLE IF NOT EXISTS ai_call_events (
  id text PRIMARY KEY,
  call_id text NOT NULL REFERENCES ai_calls(id),
  sequence bigint NOT NULL CHECK (sequence BETWEEN 1 AND 9007199254740991),
  state text NOT NULL CHECK (state IN ('RESERVED','DISPATCHED','SETTLED','RELEASED','UNKNOWN')),
  actor_id text NOT NULL,
  reason text,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  UNIQUE(call_id,sequence)
);

-- No plaintext prompts, credentials, tokens, or arbitrary response/log payloads
-- belong in snapshots or events. Service validation restricts route parameters.
DO $$
DECLARE relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY['ai_platform_models','ai_platform_model_versions','ai_route_versions',
    'ai_route_mappings','ai_channel_price_versions','ai_product_rule_versions','ai_order_snapshots',
    'ai_grant_snapshots','ai_benefits','ai_order_commands','ai_call_events'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = to_regclass(relation_name) AND tgname = 'ai_commerce_immutable') THEN
      EXECUTE format('CREATE TRIGGER ai_commerce_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION ai_commerce_reject_mutation()',relation_name);
    END IF;
  END LOOP;
END $$;
