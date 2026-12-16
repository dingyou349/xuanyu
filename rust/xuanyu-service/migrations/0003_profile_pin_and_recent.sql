-- Profile pin and recent usage metadata for Archive Workbench & QuickProfileDrawer.
ALTER TABLE profiles ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1));
ALTER TABLE profiles ADD COLUMN last_used_at_ms INTEGER;
CREATE INDEX profiles_pinned_idx ON profiles(pinned DESC, position, created_at_ms) WHERE deleted_at IS NULL;
