-- Product identity and historical orders remain unchanged; new writes use this version.
ALTER TABLE products ADD COLUMN IF NOT EXISTS admin_version bigint NOT NULL DEFAULT 0;
