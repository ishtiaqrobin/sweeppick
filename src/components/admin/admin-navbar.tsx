"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, Menu } from "lucide-react";
import { ThemeToggle } from "@/components/public/theme-toggle";

const SECTION_TITLES: Array<{ prefix: string; title: string; exact?: boolean }> = [
  { prefix: "/admin", title: "Dashboard", exact: true },
  { prefix: "/admin/posts", title: "Posts" },
  { prefix: "/admin/calendar", title: "Content Calendar" },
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
  return match?.title ?? "Sweep Pick CMS";
}

/**
 * Fixed top navbar for the admin content area.
 * Mobile: sticky full-width bar with hamburger (opens the left drawer).
 * lg+: fixed across the content area (offset by the fixed w-64 sidebar).
 */
export function AdminNavbar({
  userEmail,
  onMenuClick,
}: {
  userEmail: string;
  onMenuClick: () => void;
}) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 lg:fixed lg:top-0 lg:right-0 lg:left-64 lg:px-8">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open menu"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="min-w-0 truncate font-serif text-lg font-bold">
          {sectionTitle(pathname)}
        </h1>
      </div>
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
