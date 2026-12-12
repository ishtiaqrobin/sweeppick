"use client";

import * as React from "react";
import { List } from "lucide-react";
import type { TocItem } from "@/lib/post-processor";
import { cn } from "@/lib/utils";

export function TableOfContents({
  items,
  mobile = false,
}: {
  items: TocItem[];
  mobile?: boolean;
}) {
  const [activeId, setActiveId] = React.useState<string>(items[0]?.id ?? "");

  React.useEffect(() => {
    if (mobile || items.length === 0) return;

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
  }, [items, mobile]);

  if (items.length === 0) return null;

  if (mobile) {
    return (
      <details className="my-5 rounded-lg border border-border bg-card p-4 lg:hidden">
        <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-foreground">
          <List className="h-4 w-4 text-primary" />
          <span>In This Guide ({items.length} sections)</span>
        </summary>
        <nav aria-label="Table of contents" className="mt-3 space-y-2 border-t border-border pt-3">
          {items.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={cn(
                "block text-sm text-muted-foreground hover:text-primary",
                item.level === 3 && "pl-4 text-xs"
              )}
            >
              {item.text}
            </a>
          ))}
        </nav>
      </details>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
        <List className="h-3.5 w-3.5 text-primary" />
        <span>On This Page</span>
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
    </div>
  );
}

