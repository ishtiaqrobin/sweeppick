import Link from "next/link";
import type { CategoryRecord } from "@/db/schema";

export function SiteFooter({
  siteName,
  tagline,
  disclosureText,
  youtubeChannelUrl,
  categories,
}: {
  siteName: string;
  tagline: string;
  disclosureText: string;
  youtubeChannelUrl?: string | null;
  categories: CategoryRecord[];
}) {
  const year = new Date().getUTCFullYear();

  return (
    <footer className="mt-16 border-t border-border bg-card text-card-foreground">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <Link href="/" className="font-serif text-2xl font-bold text-foreground">
              {siteName}
            </Link>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              {tagline}
            </p>
            <p className="mt-4 rounded-md border border-border bg-background/70 p-3 text-xs leading-relaxed text-muted-foreground">
              {disclosureText}
            </p>
          </div>

          <div>
            <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-foreground">
              Browse Categories
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {categories.slice(0, 8).map((cat) => (
                <li key={cat.id}>
                  <Link href={`/category/${cat.slug}`} className="hover:text-primary">
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-foreground">
              Editorial & Legal
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/about" className="hover:text-primary">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/how-we-research" className="hover:text-primary">
                  How We Research
                </Link>
              </li>
              <li>
                <Link href="/editorial-policy" className="hover:text-primary">
                  Editorial Policy
                </Link>
              </li>
              <li>
                <Link href="/affiliate-disclosure" className="hover:text-primary">
                  Affiliate Disclosure
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="hover:text-primary">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-primary">
                  Terms of Use
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-primary">
                  Contact
                </Link>
              </li>
              {youtubeChannelUrl && (
                <li>
                  <a
                    href={youtubeChannelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-primary hover:underline"
                  >
                    YouTube Channel ↗
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row">
          <p>
            © {year} {siteName}. Independent editorial reviews.
          </p>
          <div className="flex items-center gap-4">
            <Link href="/rss.xml" className="hover:text-primary">
              RSS Feed
            </Link>
            <Link href="/sitemap.xml" className="hover:text-primary">
              Sitemap
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

