"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { ThemeToggle } from "@/components/public/theme-toggle";

const SECTION_TITLES: Array<{ prefix: string; title: string; exact?: boolean }> = [
  { prefix: "/admin", title: "Dashboard", exact: true },
  { prefix: "/admin/posts", title: "Posts" },
  { prefix: "/admin/products", title: "Manual Products" },
  { prefix: "/admin/categories", title: "Categories" },
  { prefix: "/admin/media", title: "R2 Media" },
  { prefix: "/admin/redirects", title: "301 Redirects" },
  { prefix: "/admin/affiliate", title: "Safety Center" },
  { prefix: "/admin/settings", title: "Settings & Keys" },
];

function sectionTitle(pathname: string): string {
  const match = SECTION_TITLES.filter((item) =>
    item.exact
      ? pathname === item.prefix
      : pathname === item.prefix || pathname.startsWith(`${item.prefix}/`)
  ).sort((a, b) => b.prefix.length - a.prefix.length)[0];
  return match?.title ?? "SweepPick CMS";
}

/**
 * Fixed top navbar for the admin content area.
 * Mobile: sticky in-flow bar under the collapsed sidebar block.
 * lg+: fixed across the content area (offset by the fixed w-64 sidebar).
 */
export function AdminNavbar({ userEmail }: { userEmail: string }) {
  const pathname = usePathname();

  return (
    <header className="scroll-lock-right-compensate sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 lg:fixed lg:top-0 lg:right-0 lg:left-64 lg:px-8">
      <h1 className="min-w-0 truncate font-serif text-lg font-bold">
        {sectionTitle(pathname)}
      </h1>
      <div className="flex shrink-0 items-center gap-3">
        <span className="hidden max-w-56 truncate text-xs text-muted-foreground md:block">
          {userEmail}
        </span>
        <Link
          href="/"
          target="_blank"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <span className="hidden sm:inline">View Site</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
        <ThemeToggle />
      </div>
    </header>
  );
}
