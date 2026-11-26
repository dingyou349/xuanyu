-- Append-only, signed administrator evidence. Existing connection versions and
-- catalog snapshots are also append-only: replacements get new identities.
CREATE TABLE IF NOT EXISTS ai_legacy_capability_attestations (
  id text PRIMARY KEY,
  preview_digest text NOT NULL CHECK (preview_digest ~ '^[a-f0-9]{64}$'),
  state_version bigint NOT NULL CHECK (state_version >= 0),
  connection_id text NOT NULL REFERENCES admin_ai_provider_connections(id),
  snapshot_id text NOT NULL REFERENCES admin_ai_provider_snapshots(id),
  model_id text NOT NULL,
  upstream_model_id text NOT NULL,
  supports_chat boolean NOT NULL,
  supports_analysis boolean NOT NULL,
  evidence text NOT NULL CHECK (length(evidence) BETWEEN 5 AND 1000),
  reason text NOT NULL CHECK (length(reason) BETWEEN 3 AND 500),
  actor_id text NOT NULL REFERENCES accounts(id),
  request_id text NOT NULL,
  audit_id text NOT NULL REFERENCES admin_audit_events(id),
  signed_key_id text NOT NULL,
  signature text NOT NULL CHECK (signature ~ '^[a-f0-9]{64}$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS ai_legacy_capability_preview_idx ON ai_legacy_capability_attestations(preview_digest,model_id,created_at DESC,id DESC);

CREATE OR REPLACE FUNCTION ai_authority_reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'admin_audit_events' THEN
    IF OLD.action <> 'AI_LEGACY_CAPABILITY_CONFIRMED' THEN
      IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
      IF NEW.action <> 'AI_LEGACY_CAPABILITY_CONFIRMED' THEN RETURN NEW; END IF;
    END IF;
  END IF;
  RAISE EXCEPTION 'immutable AI authority record';
END
$$;
DROP TRIGGER IF EXISTS ai_authority_connection_immutable ON admin_ai_provider_connections;
CREATE TRIGGER ai_authority_connection_immutable BEFORE UPDATE OR DELETE ON admin_ai_provider_connections
  FOR EACH ROW EXECUTE FUNCTION ai_authority_reject_mutation();
ALTER TABLE admin_ai_provider_connections ENABLE ALWAYS TRIGGER ai_authority_connection_immutable;
DROP TRIGGER IF EXISTS ai_authority_snapshot_immutable ON admin_ai_provider_snapshots;
CREATE TRIGGER ai_authority_snapshot_immutable BEFORE UPDATE OR DELETE ON admin_ai_provider_snapshots
  FOR EACH ROW EXECUTE FUNCTION ai_authority_reject_mutation();
ALTER TABLE admin_ai_provider_snapshots ENABLE ALWAYS TRIGGER ai_authority_snapshot_immutable;
DROP TRIGGER IF EXISTS ai_authority_attestation_immutable ON ai_legacy_capability_attestations;
CREATE TRIGGER ai_authority_attestation_immutable BEFORE UPDATE OR DELETE ON ai_legacy_capability_attestations
  FOR EACH ROW EXECUTE FUNCTION ai_authority_reject_mutation();
ALTER TABLE ai_legacy_capability_attestations ENABLE ALWAYS TRIGGER ai_authority_attestation_immutable;
DROP TRIGGER IF EXISTS ai_authority_audit_immutable ON admin_audit_events;
CREATE TRIGGER ai_authority_audit_immutable BEFORE UPDATE OR DELETE ON admin_audit_events
  FOR EACH ROW EXECUTE FUNCTION ai_authority_reject_mutation();
ALTER TABLE admin_audit_events ENABLE ALWAYS TRIGGER ai_authority_audit_immutable;
