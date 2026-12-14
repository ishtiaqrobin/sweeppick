"use client";

import * as React from "react";
import { ChevronDown, List } from "lucide-react";
import type { TocItem } from "@/lib/post-processor";
import { cn } from "@/lib/utils";

export function TableOfContents({
  items,
}: {
  items: TocItem[];
}) {
  const [activeId, setActiveId] = React.useState<string>(items[0]?.id ?? "");

  React.useEffect(() => {
    if (items.length === 0) return;

    const elements = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: "-90px 0px -65% 0px", threshold: 0.1 }
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) return null;

  // Collapsed by default on every device: "In This Guide (N sections)",
  // expanding to the full On This Page list on click.
  return (
    <details className="rounded-xl border border-border bg-card p-5">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
        <List className="h-4 w-4 text-primary" />
        <span>
          In This Guide{" "}
          <span className="font-normal text-muted-foreground">({items.length} sections)</span>
        </span>
        <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground" />
      </summary>
      <div className="mb-2 mt-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">
        On This Page
      </div>
      <nav aria-label="Table of contents" className="space-y-2">
        {items.map((item) => {
          const isActive = activeId === item.id;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={cn(
                "block border-l-2 py-0.5 pl-3 text-sm transition-colors",
                item.level === 3 && "pl-6 text-xs",
                isActive
                  ? "border-primary font-semibold text-primary"
                  : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
              )}
            >
              {item.text}
            </a>
          );
        })}
      </nav>
    </details>
  );
}
