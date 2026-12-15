export const SITE_DEFAULTS = {
  siteName: "Sweep Pick",
  tagline: "Robot Vacuum & Smart Cleaning Picks",
  defaultUrl: "https://sweeppick.com",
  defaultMediaUrl: "https://media.sweeppick.com",
  defaultAuthor: "Sweep Pick Editorial",
  defaultDisclosure: "As an Amazon Associate I earn from qualifying purchases.",
} as const;

/**
 * Post types. `buying_guide` is the guide type and `info` is the informative
 * type; both keep their original stored values so writer/API payloads stay
 * stable. `troubleshooting` covers fix-it content (error codes, mapping
 * failures, dock problems).
 */
export const POST_TYPES = [
  "roundup",
  "review",
  "comparison",
  "buying_guide",
  "howto",
  "troubleshooting",
  "info",
  "qa",
] as const;

export type PostType = (typeof POST_TYPES)[number];

export const POST_TYPE_LABELS: Record<PostType, string> = {
  roundup: "Best / Roundup",
  review: "Review",
  comparison: "Comparison",
  buying_guide: "Guide",
  howto: "How-To",
  troubleshooting: "Troubleshooting",
  info: "Informative",
  qa: "Q&A",
};

export const ROUTE_PREFIXES = [
  "best",
  "reviews",
  "compare",
  "how-to",
  "guides",
  "troubleshooting",
] as const;
export type RoutePrefix = (typeof ROUTE_PREFIXES)[number];

export const POST_STATUSES = ["draft", "scheduled", "published", "archived"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const AFFILIATE_MODES = ["active", "disabled"] as const;
export type AffiliateMode = (typeof AFFILIATE_MODES)[number];

export const ALLOWED_IMAGE_MIMES = [
  "image/webp",
  "image/jpeg",
  "image/png",
  "image/avif",
] as const;

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Cloudflare Workers Web Crypto enforces a hard platform ceiling of 100,000 PBKDF2 iterations.
 * Requesting > 100,000 throws NotSupportedError in production workerd.
 */
export const MAX_PBKDF2_ITERATIONS = 100_000;
export const SESSION_COOKIE_NAME = "sp_admin_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface DefaultCategory {
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

/**
 * Canonical vacuum taxonomy (robot-first). The seed script inserts these into
 * D1; the public layout/homepage also use them as a pre-seed fallback so nav
 * and browse sections render before the first seed runs. Category pages
 * themselves require the seeded rows.
 */
export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: "Robot Vacuums", slug: "robot-vacuums", sortOrder: 1,
    description: "Robot vacuum reviews, comparisons, and buying guides — navigation, obstacle avoidance, suction, and dock features explained without hype." },
  { name: "Robot Vacuum & Mop", slug: "robot-vacuum-and-mop", sortOrder: 2,
    description: "2-in-1 robot vacuum and mop combos: mop lift, pad washing, water tanks, and which models actually keep hard floors clean." },
  { name: "Self-Emptying", slug: "self-emptying", sortOrder: 3,
    description: "Self-emptying robot vacuums and auto-empty docks — bag vs. bagless, dock size, and how long you can really go between empties." },
  { name: "Pet Hair", slug: "pet-hair", sortOrder: 4,
    description: "Vacuums for pet hair on carpet and hard floors: tangle-free brush rolls, filtration, and obstacle avoidance that handles pet waste." },
  { name: "Budget", slug: "budget", sortOrder: 5,
    description: "Budget robot vacuums and stick vacuums that skip the gimmicks — what you give up at each price tier and what still matters." },
  { name: "LiDAR Navigation", slug: "lidar-navigation", sortOrder: 6,
    description: "LiDAR (laser) navigation robot vacuums: mapping accuracy, multi-floor maps, no-go zones, and LiDAR vs. camera navigation." },
  { name: "Cordless Stick", slug: "cordless-stick", sortOrder: 7,
    description: "Cordless stick vacuums for quick cleans and whole-home use: runtime, suction, attachments, and dustbin capacity." },
  { name: "Handheld", slug: "handheld", sortOrder: 8,
    description: "Handheld vacuums for cars, stairs, upholstery, and small spills — compact picks with honest runtime expectations." },
  { name: "Upright", slug: "upright", sortOrder: 9,
    description: "Upright vacuums for deep carpet cleaning: brush height adjustment, hose reach, and bagged vs. bagless trade-offs." },
  { name: "Wet-Dry", slug: "wet-dry", sortOrder: 10,
    description: "Wet-dry vacuums and hard-floor washers that vacuum and mop in one pass — clean/dirty water tanks and self-cleaning cycles." },
  { name: "Accessories", slug: "accessories", sortOrder: 11,
    description: "Replacement filters, brush rolls, mop pads, dust bags, and other vacuum accessories — what to replace and when." },
  { name: "Guides", slug: "guides", sortOrder: 12,
    description: "Vacuum buying guides and explainers: suction (Pa), navigation types, dock functions, and how to choose for your floors and home size." },
  { name: "Comparisons", slug: "comparisons", sortOrder: 13,
    description: "Head-to-head vacuum comparisons — model vs. model spec breakdowns so you can see exactly what the extra money buys." },
  { name: "Troubleshooting", slug: "troubleshooting", sortOrder: 14,
    description: "Fix common robot vacuum problems: mapping errors, dock not emptying, Wi-Fi disconnects, cliff sensor and brush errors." },
];

/** Navigation types used by the vacuum product model. */
export const NAVIGATION_TYPES = [
  "lidar",
  "vslam-camera",
  "lidar-camera",
  "gyroscope",
  "random-bump",
  "none",
] as const;
export type NavigationType = (typeof NAVIGATION_TYPES)[number];

export const MOP_TYPES = [
  "none",
  "drag-pad",
  "vibrating-pad",
  "rotating-pads",
  "roller",
] as const;
export type MopType = (typeof MOP_TYPES)[number];

export const DOCK_FUNCTIONS = [
  "self-empty",
  "mop-wash",
  "mop-dry",
  "water-refill",
  "detergent",
  "charging-only",
] as const;
export type DockFunction = (typeof DOCK_FUNCTIONS)[number];

export const FLOOR_TYPES = [
  "hardwood",
  "tile",
  "laminate",
  "low-pile-carpet",
  "high-pile-carpet",
  "mixed",
] as const;
export type FloorType = (typeof FLOOR_TYPES)[number];
