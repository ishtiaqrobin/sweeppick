-- 0003_howto_steps.sql: structured How-To steps on posts (2026-12-15)
-- IMPORTANT DEPLOY ORDER: apply this migration to remote D1 BEFORE deploying
-- code that includes posts.how_to_steps_json in the drizzle schema —
-- otherwise every post query selects a missing column and fails.
--   npx wrangler d1 migrations apply sweeppick-db --remote
-- or paste this file into Cloudflare Dashboard > D1 > sweeppick-db > Console.
-- Note: 0001/0002 were applied via the dashboard console, so wrangler's
-- migration tracker may try to re-run them; if so, paste only the ALTER
-- below into the console instead.

ALTER TABLE posts ADD COLUMN how_to_steps_json TEXT;
