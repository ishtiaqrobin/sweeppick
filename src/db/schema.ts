import {
  sqliteTable,
  integer,
  text,
  real,
  primaryKey,
  index,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

export const posts = sqliteTable(
  "posts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    postType: text("post_type", {
      enum: [
        "roundup",
        "review",
        "comparison",
        "buying_guide",
        "howto",
        "troubleshooting",
        "info",
        "qa",
      ],
    }).notNull(),
    routePrefix: text("route_prefix", {
      enum: ["best", "reviews", "compare", "how-to", "guides", "troubleshooting"],
    }).notNull(),
    excerpt: text("excerpt"),
    contentHtml: text("content_html").notNull(),
    contentText: text("content_text").notNull().default(""),
    tocJson: text("toc_json"),
    faqJson: text("faq_json"),
    productsJson: text("products_json"),
    status: text("status", {
      enum: ["draft", "scheduled", "published", "archived"],
    })
      .notNull()
      .default("draft"),
    publishedAt: integer("published_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    featuredImageUrl: text("featured_image_url"),
    featuredImageAlt: text("featured_image_alt"),
    youtubeVideoId: text("youtube_video_id"),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    focusKeyword: text("focus_keyword"),
    canonicalUrl: text("canonical_url"),
    // 1 = exclude from search indexes + sitemap (migration 0001)
    noindex: integer("noindex").notNull().default(0),
    ogImageUrl: text("og_image_url"),
    rating: real("rating"),
    verdictSummary: text("verdict_summary"),
    // JSON array of {name, text} steps for how-to posts (migration 0003).
    // DEPLOY ORDER: apply 0003 to remote D1 before deploying code with this
    // column — drizzle selects it on every post query.
    howToStepsJson: text("how_to_steps_json"),
    authorName: text("author_name"),
    wordCount: integer("word_count").notNull().default(0),
    readingTimeMin: integer("reading_time_min").notNull().default(1),
    sourceSoftware: text("source_software", {
      enum: ["manual", "sweeppick_writer"],
    })
      .notNull()
      .default("manual"),
    viewCount: integer("view_count").notNull().default(0),
  },
  (table) => [
    uniqueIndex("uq_posts_prefix_slug").on(table.routePrefix, table.slug),
    index("idx_posts_status_published").on(table.status, table.publishedAt),
    index("idx_posts_prefix_status").on(table.routePrefix, table.status, table.publishedAt),
  ]
);

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  seoTitle: text("seo_title"),
  seoDescription: text("seo_description"),
  parentId: integer("parent_id").references((): AnySQLiteColumn => categories.id, {
    onDelete: "set null",
  }),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});

export const postCategories = sqliteTable(
  "post_categories",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.categoryId] }),
    index("idx_post_categories_cat").on(table.categoryId, table.postId),
  ]
);

export const media = sqliteTable(
  "media",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    r2Key: text("r2_key").notNull().unique(),
    url: text("url").notNull(),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    width: integer("width"),
    height: integer("height"),
    altText: text("alt_text"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_media_created").on(table.createdAt)]
);

export const siteSettings = sqliteTable("site_settings", {
  id: integer("id").primaryKey().default(1),
  siteName: text("site_name").notNull().default("Sweep Pick"),
  tagline: text("tagline").default("Robot Vacuum & Smart Cleaning Picks"),
  logoUrl: text("logo_url"),
  amazonTagUs: text("amazon_tag_us").notNull().default(""),
  amazonTagUk: text("amazon_tag_uk").notNull().default(""),
  amazonTagCa: text("amazon_tag_ca").notNull().default(""),
  affiliateMode: text("affiliate_mode", { enum: ["active", "disabled"] })
    .notNull()
    .default("active"),
  onelinkEnabled: integer("onelink_enabled").notNull().default(1),
  youtubeChannelUrl: text("youtube_channel_url"),
  authorName: text("author_name").notNull().default("Sweep Pick Editorial"),
  authorBio: text("author_bio"),
  authorAvatarUrl: text("author_avatar_url"),
  indexnowKey: text("indexnow_key"),
  disclosureText: text("disclosure_text")
    .notNull()
    .default("As an Amazon Associate I earn from qualifying purchases."),
  updatedAt: integer("updated_at").notNull(),
});

/**
 * Vacuum product entity. `asin` is the primary (US) ASIN; UK/CA ASINs are
 * stored separately because the same model often has different ASINs per
 * marketplace. `ourRating` is Sweep Pick's own editorial score — never an
 * Amazon star rating — and no price fields exist by design (Amazon
 * Associates rules: no static prices without the Creators API).
 */
export const manualProducts = sqliteTable(
  "manual_products",
  {
    asin: text("asin").primaryKey(),
    asinUk: text("asin_uk"),
    asinCa: text("asin_ca"),
    title: text("title").notNull(),
    brand: text("brand"),
    model: text("model"),
    imageUrl: text("image_url"),
    imageAlt: text("image_alt"),
    specsJson: text("specs_json"),
    // Vacuum specifications (manufacturer-stated, verified against manuals/listings)
    suctionPa: integer("suction_pa"),
    navigationType: text("navigation_type", {
      enum: ["lidar", "vslam-camera", "lidar-camera", "gyroscope", "random-bump", "none"],
    }),
    obstacleAvoidance: text("obstacle_avoidance"),
    mopType: text("mop_type", {
      enum: ["none", "drag-pad", "vibrating-pad", "rotating-pads", "roller"],
    }),
    dockFunctionsJson: text("dock_functions_json"),
    batteryMinutes: integer("battery_minutes"),
    dustbinMl: integer("dustbin_ml"),
    waterTankMl: integer("water_tank_ml"),
    heightCm: real("height_cm"),
    noiseDb: integer("noise_db"),
    floorTypesJson: text("floor_types_json"),
    petHairSuitability: text("pet_hair_suitability"),
    appVoiceSupport: text("app_voice_support"),
    // Editorial judgement (Sweep Pick's own, clearly labelled as such)
    ourRating: real("our_rating"),
    ourVerdict: text("our_verdict"),
    prosJson: text("pros_json"),
    consJson: text("cons_json"),
    bestFor: text("best_for"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_manual_products_updated").on(table.updatedAt)]
);

export const productCache = sqliteTable(
  "product_cache",
  {
    asin: text("asin").primaryKey(),
    marketplace: text("marketplace").notNull().default("US"),
    dataJson: text("data_json").notNull(),
    infoCachedAt: integer("info_cached_at").notNull(),
    offerCachedAt: integer("offer_cached_at").notNull(),
  },
  (table) => [index("idx_product_cache_offer").on(table.offerCachedAt)]
);

export const clickEvents = sqliteTable(
  "click_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    postId: integer("post_id").references(() => posts.id, { onDelete: "set null" }),
    asin: text("asin"),
    country: text("country"),
    placement: text("placement"),
    clickedAt: integer("clicked_at").notNull(),
  },
  (table) => [
    index("idx_clicks_post").on(table.postId, table.clickedAt),
    index("idx_clicks_date").on(table.clickedAt),
    index("idx_clicks_asin").on(table.asin, table.clickedAt),
  ]
);

export const redirects = sqliteTable("redirects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fromPath: text("from_path").notNull().unique(),
  toPath: text("to_path").notNull(),
  statusCode: integer("status_code").notNull().default(301),
  createdAt: integer("created_at").notNull(),
});

export const adminUsers = sqliteTable("admin_users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at").notNull(),
  lastLoginAt: integer("last_login_at"),
});

export const tagChangeLog = sqliteTable(
  "tag_change_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    oldTag: text("old_tag"),
    newTag: text("new_tag"),
    mode: text("mode", {
      enum: ["bulk_replace", "emergency_disable", "emergency_enable"],
    }).notNull(),
    affected: integer("affected").notNull().default(0),
    createdAt: integer("created_at").notNull(),
    createdBy: integer("created_by").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
  },
  (table) => [index("idx_tag_log_created").on(table.createdAt)]
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull(),
    userAgent: text("user_agent"),
    ipHash: text("ip_hash"),
  },
  (table) => [index("idx_sessions_expiry").on(table.expiresAt)]
);

export const apiKeys = sqliteTable("api_keys", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  createdAt: integer("created_at").notNull(),
  lastUsedAt: integer("last_used_at"),
  revokedAt: integer("revoked_at"),
});

export const authRateLimits = sqliteTable("auth_rate_limits", {
  rateKey: text("rate_key").primaryKey(),
  attempts: integer("attempts").notNull().default(0),
  windowStart: integer("window_start").notNull(),
  lockedUntil: integer("locked_until").notNull().default(0),
});

/** Recent 404 paths (upserted by the not-found beacon; migration 0001). */
export const notFoundLog = sqliteTable(
  "not_found_log",
  {
    path: text("path").primaryKey(),
    hitCount: integer("hit_count").notNull().default(1),
    firstSeen: integer("first_seen").notNull(),
    lastSeen: integer("last_seen").notNull(),
  },
  (table) => [index("idx_not_found_hits").on(table.hitCount, table.lastSeen)]
);

/**
 * Lightweight post revisions (migration 0002): snapshot of the PREVIOUS
 * version taken before every update, pruned to the last 10 per post.
 */
export const postRevisions = sqliteTable(
  "post_revisions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    excerpt: text("excerpt"),
    contentHtml: text("content_html").notNull(),
    status: text("status", {
      enum: ["draft", "scheduled", "published", "archived"],
    }).notNull(),
    wordCount: integer("word_count").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_post_revisions_post").on(table.postId, table.createdAt)]
);

/** Small key/value store for admin status (e.g. last IndexNow ping). */
export const siteMeta = sqliteTable("site_meta", {
  key: text("key").primaryKey(),
  value: text("value"),
  updatedAt: integer("updated_at").notNull(),
});

export type PostRecord = typeof posts.$inferSelect;
export type NewPostRecord = typeof posts.$inferInsert;
export type CategoryRecord = typeof categories.$inferSelect;
export type MediaRecord = typeof media.$inferSelect;
export type SiteSettingsRecord = typeof siteSettings.$inferSelect;
export type ManualProductRecord = typeof manualProducts.$inferSelect;
export type RedirectRecord = typeof redirects.$inferSelect;
export type AdminUserRecord = typeof adminUsers.$inferSelect;
export type SessionRecord = typeof sessions.$inferSelect;
export type ApiKeyRecord = typeof apiKeys.$inferSelect;
export type TagChangeLogRecord = typeof tagChangeLog.$inferSelect;
export type PostRevisionRecord = typeof postRevisions.$inferSelect;

