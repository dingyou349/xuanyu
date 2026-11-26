-- Additive storage only: do not infer an old default or a historic consent.
ALTER TABLE ai_commerce_state ADD COLUMN IF NOT EXISTS default_model_id text REFERENCES ai_platform_models(id);
ALTER TABLE ai_calls ADD COLUMN IF NOT EXISTS consent_provider_ids jsonb
  CHECK (consent_provider_ids IS NULL OR jsonb_typeof(consent_provider_ids)='array');
