import Link from "next/link";
import { RobotVacuum, Search } from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import type { CategoryRecord } from "@/db/schema";

export function SiteHeader({
  siteName,
  categories,
}: {
  siteName: string;
  categories: CategoryRecord[];
}) {
  const navCategories = categories.slice(0, 5);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <RobotVacuum className="h-5 w-5" />
          </span>
          <span className="font-serif text-xl font-bold tracking-tight text-foreground">
            {siteName}
          </span>
        </Link>

        <nav aria-label="Primary categories" className="hidden items-center gap-6 md:flex">
          {navCategories.map((cat) => (
            <Link
              key={cat.id}
              href={`/category/${cat.slug}`}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              {cat.name}
            </Link>
          ))}
          <Link
            href="/how-we-research"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            How We Research
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/search"
            aria-label="Search vacuum reviews and guides"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Search vacuums…</span>
          </Link>
          <ThemeToggle />
        </div>
      </div>

      {navCategories.length > 0 && (
        <div className="relative flex items-center gap-4 overflow-x-auto border-t border-border/60 px-4 py-2 text-xs font-medium md:hidden">
          {navCategories.map((cat) => (
            <Link
              key={cat.id}
              href={`/category/${cat.slug}`}
              className="shrink-0 text-muted-foreground hover:text-primary"
            >
              {cat.name}
            </Link>
          ))}
          <Link
            href="/how-we-research"
            className="shrink-0 text-muted-foreground hover:text-primary"
          >
            How We Research
          </Link>
        </div>
      )}
    </header>
  );
}

