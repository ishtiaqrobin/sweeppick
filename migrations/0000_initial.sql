-- 0000_initial.sql: SweepPick D1 Schema (14 Core Tables + FTS5 Search & Triggers)

CREATE TABLE IF NOT EXISTS posts (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  title              TEXT    NOT NULL,
  slug               TEXT    NOT NULL,
  post_type          TEXT    NOT NULL
                     CHECK (post_type IN ('roundup','review','comparison','buying_guide','howto','troubleshooting','info','qa')),
  route_prefix       TEXT    NOT NULL
                     CHECK (route_prefix IN ('best','reviews','compare','how-to','guides','troubleshooting')),
  excerpt            TEXT,
  content_html       TEXT    NOT NULL,
  content_text       TEXT    NOT NULL DEFAULT '',
  toc_json           TEXT,
  faq_json           TEXT,
  products_json      TEXT,
  status             TEXT    NOT NULL DEFAULT 'draft'
                     CHECK (status IN ('draft','scheduled','published','archived')),
  published_at       INTEGER,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  featured_image_url TEXT,
  featured_image_alt TEXT,
  youtube_video_id   TEXT,
  seo_title          TEXT,
  seo_description    TEXT,
  focus_keyword      TEXT,
  canonical_url      TEXT,
  rating             REAL,
  verdict_summary    TEXT,
  author_name        TEXT,
  word_count         INTEGER NOT NULL DEFAULT 0,
  reading_time_min   INTEGER NOT NULL DEFAULT 1,
  source_software    TEXT    NOT NULL DEFAULT 'manual'
                     CHECK (source_software IN ('manual','sweeppick_writer')),
  view_count         INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_posts_prefix_slug ON posts(route_prefix, slug);
CREATE INDEX IF NOT EXISTS idx_posts_status_published ON posts(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_prefix_status ON posts(route_prefix, status, published_at DESC);

CREATE TABLE IF NOT EXISTS categories (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,
  slug            TEXT    NOT NULL UNIQUE,
  description     TEXT,
  seo_title       TEXT,
  seo_description TEXT,
  parent_id       INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS post_categories (
  post_id     INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_post_categories_cat ON post_categories(category_id, post_id);

CREATE TABLE IF NOT EXISTS media (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  r2_key      TEXT    NOT NULL UNIQUE,
  url         TEXT    NOT NULL,
  filename    TEXT    NOT NULL,
  mime_type   TEXT    NOT NULL,
  size_bytes  INTEGER NOT NULL,
  width       INTEGER,
  height      INTEGER,
  alt_text    TEXT,
  created_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_media_created ON media(created_at DESC);

CREATE TABLE IF NOT EXISTS site_settings (
  id                  INTEGER PRIMARY KEY CHECK (id = 1),
  site_name           TEXT    NOT NULL DEFAULT 'SweepPick',
  tagline             TEXT    DEFAULT 'Robot Vacuum & Smart Cleaning Picks',
  logo_url            TEXT,
  amazon_tag_us       TEXT    NOT NULL DEFAULT '',
  amazon_tag_uk       TEXT    NOT NULL DEFAULT '',
  amazon_tag_ca       TEXT    NOT NULL DEFAULT '',
  affiliate_mode      TEXT    NOT NULL DEFAULT 'active'
                      CHECK (affiliate_mode IN ('active','disabled')),
  onelink_enabled     INTEGER NOT NULL DEFAULT 1,
  youtube_channel_url TEXT,
  author_name         TEXT    NOT NULL DEFAULT 'SweepPick Editorial',
  author_bio          TEXT,
  author_avatar_url   TEXT,
  indexnow_key        TEXT,
  disclosure_text     TEXT    NOT NULL DEFAULT 'As an Amazon Associate I earn from qualifying purchases.',
  updated_at          INTEGER NOT NULL
);

-- Vacuum product entity: asin = primary (US) ASIN; asin_uk/asin_ca per-locale.
-- our_rating is SweepPick's own editorial score, never an Amazon rating.
-- No price columns by design (Associates rules without Creators API).
CREATE TABLE IF NOT EXISTS manual_products (
  asin                 TEXT    PRIMARY KEY,
  asin_uk              TEXT,
  asin_ca              TEXT,
  title                TEXT    NOT NULL,
  brand                TEXT,
  model                TEXT,
  image_url            TEXT,
  image_alt            TEXT,
  specs_json           TEXT,
  suction_pa           INTEGER,
  navigation_type      TEXT CHECK (navigation_type IN ('lidar','vslam-camera','lidar-camera','gyroscope','random-bump','none')),
  obstacle_avoidance   TEXT,
  mop_type             TEXT CHECK (mop_type IN ('none','drag-pad','vibrating-pad','rotating-pads','roller')),
  dock_functions_json  TEXT,
  battery_minutes      INTEGER,
  dustbin_ml           INTEGER,
  water_tank_ml        INTEGER,
  height_cm            REAL,
  noise_db             INTEGER,
  floor_types_json     TEXT,
  pet_hair_suitability TEXT,
  app_voice_support    TEXT,
  our_rating           REAL,
  our_verdict          TEXT,
  pros_json            TEXT,
  cons_json            TEXT,
  best_for             TEXT,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_manual_products_updated ON manual_products(updated_at DESC);

CREATE TABLE IF NOT EXISTS product_cache (
  asin            TEXT    PRIMARY KEY,
  marketplace     TEXT    NOT NULL DEFAULT 'US',
  data_json       TEXT    NOT NULL,
  info_cached_at  INTEGER NOT NULL,
  offer_cached_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_product_cache_offer ON product_cache(offer_cached_at);

CREATE TABLE IF NOT EXISTS click_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  asin       TEXT,
  country    TEXT,
  placement  TEXT,
  clicked_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_clicks_post ON click_events(post_id, clicked_at DESC);
CREATE INDEX IF NOT EXISTS idx_clicks_date ON click_events(clicked_at DESC);

CREATE TABLE IF NOT EXISTS redirects (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  from_path   TEXT    NOT NULL UNIQUE,
  to_path     TEXT    NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 301,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  created_at    INTEGER NOT NULL,
  last_login_at INTEGER
);

CREATE TABLE IF NOT EXISTS tag_change_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  old_tag    TEXT,
  new_tag    TEXT,
  mode       TEXT    NOT NULL
             CHECK (mode IN ('bulk_replace','emergency_disable','emergency_enable')),
  affected   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  created_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_tag_log_created ON tag_change_log(created_at DESC);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT    PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  user_agent TEXT,
  ip_hash    TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS api_keys (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL,
  key_hash     TEXT    NOT NULL UNIQUE,
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER,
  revoked_at   INTEGER
);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  rate_key     TEXT    PRIMARY KEY,
  attempts     INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL,
  locked_until INTEGER NOT NULL DEFAULT 0
);

-- External-Content FTS5 Full-Text Search Virtual Table + Sync Triggers
CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
  title,
  excerpt,
  content_text,
  content='posts',
  content_rowid='id',
  tokenize='porter unicode61'
);

CREATE TRIGGER IF NOT EXISTS posts_ai AFTER INSERT ON posts BEGIN
  INSERT INTO posts_fts(rowid, title, excerpt, content_text)
  VALUES (new.id, new.title, COALESCE(new.excerpt, ''), new.content_text);
END;

CREATE TRIGGER IF NOT EXISTS posts_ad AFTER DELETE ON posts BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, title, excerpt, content_text)
  VALUES ('delete', old.id, old.title, COALESCE(old.excerpt, ''), old.content_text);
END;

CREATE TRIGGER IF NOT EXISTS posts_au AFTER UPDATE ON posts BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, title, excerpt, content_text)
  VALUES ('delete', old.id, old.title, COALESCE(old.excerpt, ''), old.content_text);
  INSERT INTO posts_fts(rowid, title, excerpt, content_text)
  VALUES (new.id, new.title, COALESCE(new.excerpt, ''), new.content_text);
END;

