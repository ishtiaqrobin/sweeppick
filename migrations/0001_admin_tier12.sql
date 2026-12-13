-- 0001_admin_tier12.sql: Admin Tier 1+2 features (2026-12-13)
-- IMPORTANT DEPLOY ORDER: apply this migration to remote D1 BEFORE deploying
-- code that selects posts.noindex / posts.og_image_url, otherwise post
-- queries fail. not_found_log / site_meta are accessed via guarded raw SQL
-- and are safe either way, but apply everything together.
--   npx wrangler d1 migrations apply sweeppick-db --remote
-- or paste this file into Cloudflare Dashboard > D1 > sweeppick-db > Console.

ALTER TABLE posts ADD COLUMN noindex INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN og_image_url TEXT;

CREATE TABLE IF NOT EXISTS not_found_log (
  path       TEXT PRIMARY KEY,
  hit_count  INTEGER NOT NULL DEFAULT 1,
  first_seen INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_not_found_hits ON not_found_log (hit_count DESC, last_seen DESC);

CREATE TABLE IF NOT EXISTS site_meta (
  key        TEXT PRIMARY KEY,
  value      TEXT,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_clicks_asin ON click_events (asin, clicked_at);
