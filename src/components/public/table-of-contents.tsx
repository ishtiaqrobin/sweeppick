"use client";

import * as React from "react";
import { ChevronDown, List } from "lucide-react";
import type { TocItem } from "@/lib/post-processor";
import { cn } from "@/lib/utils";

export function TableOfContents({
  items,
  variant = "desktop",
}: {
  items: TocItem[];
  /** desktop: sidebar "ON THIS PAGE" card (lg+). mobile: "In This Guide" bar (<lg). */
  variant?: "desktop" | "mobile";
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

  // Collapsed by default on every device, expanding on click. Desktop keeps
  // the "ON THIS PAGE" card design; mobile shows the "In This Guide" bar.
  const isMobile = variant === "mobile";
  return (
    <details
      className={cn(
        "rounded-xl border border-border bg-card",
        isMobile ? "p-4 lg:hidden" : "hidden p-5 lg:block"
      )}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
        <List className="h-4 w-4 shrink-0 text-primary" />
        {isMobile ? (
          <span>
            In This Guide{" "}
            <span className="font-normal text-muted-foreground">({items.length} sections)</span>
          </span>
        ) : (
          <span className="text-xs font-bold uppercase tracking-wider">
            On This Page{" "}
            <span className="font-normal normal-case tracking-normal text-muted-foreground">
              ({items.length} sections)
            </span>
          </span>
        )}
        <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
      </summary>
      <nav aria-label="Table of contents" className="mt-4 space-y-2 border-t border-border pt-4">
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
