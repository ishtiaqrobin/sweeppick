"use client";

import type { RoutePrefix } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function SerpPreview({
  title,
  seoTitle,
  description,
  slug,
  routePrefix,
}: {
  title: string;
  seoTitle: string;
  description: string;
  slug: string;
  routePrefix: RoutePrefix;
}) {
  const effectiveTitle = (seoTitle.trim() || `${title.trim() || "Untitled Guide"} | Sweep Pick`).trim();
  const effectiveDesc =
    description.trim() ||
    "Add a compelling 140–155 character meta description summarizing your hands-on test results and top pick.";
  const displayUrl = `https://sweeppick.com › ${routePrefix} › ${slug || "post-slug"}`;

  const titleLen = effectiveTitle.length;
  const descLen = effectiveDesc.length;

  return (
    <div className="rounded-lg border border-border bg-background p-4">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold uppercase tracking-wider text-muted-foreground">
          Google SERP Live Preview
        </span>
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span
            className={cn(
              titleLen > 60 ? "text-destructive" : titleLen >= 45 ? "text-green-600" : "text-muted-foreground"
            )}
          >
            Title: {titleLen}/60
          </span>
          <span
            className={cn(
              descLen > 158 ? "text-destructive" : descLen >= 120 ? "text-green-600" : "text-muted-foreground"
            )}
          >
            Meta: {descLen}/155
          </span>
        </div>
      </div>

      <div className="rounded-md border border-border/60 bg-white p-3.5 text-left dark:bg-slate-950">
        <p className="truncate text-xs text-slate-600 dark:text-slate-400">{displayUrl}</p>
        <p className="mt-0.5 line-clamp-1 font-sans text-lg font-medium text-[#1a0dab] dark:text-[#8ab4f8]">
          {effectiveTitle}
        </p>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          {effectiveDesc}
        </p>
      </div>
    </div>
  );
}

