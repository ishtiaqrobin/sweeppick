# Sweep Pick (`sweeppick.com`)

Robot Vacuum & Smart Cleaning Picks — an independent vacuum affiliate
publication (robot-vacuum-first) built with **Next.js 16 App Router**,
**TypeScript**, **Tailwind CSS v4** + shadcn-style components, **Tiptap**
editor, **Drizzle ORM** on **Cloudflare D1**, **Cloudflare R2** (media +
ISR incremental cache), and **OpenNext for Cloudflare Workers**.

Design: Newsreader (headings) + Inter (body) via `next/font`, warm ivory
light mode / warm slate dark mode, clay accent (`#d97757` / `#c6613f`).
Anthropic Serif/Sans are proprietary and are not used.

## Compliance rules baked in

- **No Amazon prices, deals, availability, or Amazon star ratings anywhere.**
  Sweep Pick has no Amazon Creators API account (`CREATORS_API_ENABLED=false`).
  Scores shown are Sweep Pick's own editorial scores, labelled as such.
- Affiliate disclosure is visible on the homepage, at the top of every
  article, and in the footer. Amazon links use `rel="nofollow sponsored noopener"`.
- **Amazon tags live only in the database** (Admin → Settings / Affiliate),
  with empty defaults. One-click bulk tag replacement (US/UK/CA separately)
  and an affiliate kill-switch are in Admin → Affiliate. No tag, analytics ID,
  API key, or password is hardcoded in this repo.

## Content model

- Categories (seeded): Robot Vacuums, Robot Vacuum & Mop, Self-Emptying,
  Pet Hair, Budget, LiDAR Navigation, Cordless Stick, Handheld, Upright,
  Wet-Dry, Accessories, Guides, Comparisons, Troubleshooting.
- Post types: roundup (`/best/`), review (`/reviews/`), comparison
  (`/compare/`), buying guide + informative + Q&A (`/guides/`), how-to
  (`/how-to/`), troubleshooting (`/troubleshooting/`). Draft / scheduled /
  published / archived, SEO fields, FAQs, structured products per post.
- Vacuum product entity: brand, model, per-locale ASINs (US/UK/CA), suction
  Pa, navigation type, obstacle avoidance, mop type, dock functions
  (self-empty / mop wash / dry / refill / detergent), battery minutes,
  dustbin ml, water tank ml, height cm, noise dB, floor types, pet-hair
  suitability, app/voice support, pros, cons, best-for, editorial score.

## SEO / rendering

SSG/ISR (`revalidate = 3600` on article/category routes) with R2 incremental
cache and on-demand revalidation from admin publish actions; sitemap,
robots (AI crawlers allowed on public content), RSS, `llms.txt`, canonical +
OpenGraph/Twitter metadata, and JSON-LD (Organization, WebSite, Person,
Article, BreadcrumbList, ItemList, FAQPage, HowTo, Review — no fake Product
offers or aggregate ratings). Scheduled publishing + daily maintenance run
via Worker cron (`custom-worker.ts` → `/api/revalidate`).

## Local development

```bash
npx pnpm@10.33.0 install --frozen-lockfile
cp .env.example .env.local   # fill local-only values, never commit
npx pnpm@10.33.0 dev
npx pnpm@10.33.0 typecheck
npx pnpm@10.33.0 lint
npx pnpm@10.33.0 test
npx pnpm@10.33.0 build:next  # plain Next build
npx pnpm@10.33.0 build       # OpenNext Cloudflare build
```

## Setup / deploy (Cloudflare)

1. Create resources: D1 `sweeppick-db`, R2 `sweeppick-media` and
   `sweeppick-isr-cache`; connect `sweeppick.com` (+ `www`) to the Worker
   and `media.sweeppick.com` to the media bucket.
2. Verify the D1 `database_id` in `wrangler.jsonc` matches the created
   `sweeppick-db` database.
3. Set secrets (values never go in git):
   `wrangler secret put SESSION_SECRET`, `API_KEY_SALT`, `INDEXNOW_KEY`,
   `CRON_SECRET`.
4. Apply migrations: `npx pnpm@10.33.0 db:migrate:remote`
5. Seed settings/categories/admin (password via env only):
   `SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD='...' npx tsx scripts/seed.ts --remote`
6. Deploy via Cloudflare Workers Builds connected to the GitHub repo
   (build command `npx pnpm@10.33.0 build`, deploy `npx wrangler deploy`)
   so pushes to `main` auto-deploy, or manually with
   `npx pnpm@10.33.0 deploy`.
7. In Admin → Settings/Affiliate, enter the real Amazon Associates tracking
   IDs for US/UK/CA (empty until then — links render without tags).
8. Optional: set `NEXT_PUBLIC_GA_MEASUREMENT_ID` in Cloudflare vars to
   enable GA4 (disabled while empty). Submit sitemap to Google Search
   Console and Bing Webmaster Tools; IndexNow key is served automatically.

## SETUP-TODO

- [x] Real D1 `database_id` in `wrangler.jsonc` (sweeppick-db; R2 buckets sweeppick-media + sweeppick-isr-cache created; zone sweeppick.com Active)
- [ ] Cloudflare secrets: `SESSION_SECRET`, `API_KEY_SALT`, `INDEXNOW_KEY`, `CRON_SECRET`
- [ ] Admin account created via seed env vars (password not in repo/chat)
- [ ] Amazon Associates tracking IDs (US/UK/CA) entered in admin — empty by default
- [ ] GA4 measurement ID (optional, env var only)
- [ ] `media.sweeppick.com` R2 custom domain + `www` redirect
- [ ] Search Console + Bing sitemap submission
