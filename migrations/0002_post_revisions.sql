-- 0002_post_revisions.sql: Lightweight post revisions (2026-12-13)
-- IMPORTANT DEPLOY ORDER: apply this migration to remote D1 BEFORE deploying
-- code that reads post_revisions (editor History panel / revisions API),
-- otherwise those queries fail. The snapshot-on-update write is guarded
-- (try/catch) so post updates keep working either way, but apply first.
--   npx wrangler d1 migrations apply sweeppick-db --remote
-- or paste this file into Cloudflare Dashboard > D1 > sweeppick-db > Console.

CREATE TABLE IF NOT EXISTS post_revisions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id      INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  slug         TEXT NOT NULL,
  excerpt      TEXT,
  content_html TEXT NOT NULL,
  status       TEXT NOT NULL,
  word_count   INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_post_revisions_post ON post_revisions (post_id, created_at);
