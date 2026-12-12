"use client";

import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AmazonButtonProps {
  href: string;
  asin?: string;
  postId?: number;
  placement?: "verdict" | "inline" | "table" | "sticky" | "final";
  label?: string;
  className?: string;
  compact?: boolean;
}

export function AmazonButton({
  href,
  asin,
  postId,
  placement = "verdict",
  label = "View on Amazon",
  className,
  compact = false,
}: AmazonButtonProps) {
  function handleClick() {
    try {
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        const payload = JSON.stringify({
          postId: postId ?? null,
          asin: asin ?? null,
          placement,
        });
        navigator.sendBeacon("/api/track-click", payload);
      }
    } catch {
      // never block user navigation
    }
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="nofollow sponsored noopener"
      onClick={handleClick}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md bg-cta-amazon font-semibold text-cta-amazon-foreground shadow-xs transition-colors hover:bg-cta-amazon-hover",
        compact ? "min-h-[38px] px-3.5 py-1.5 text-xs" : "min-h-[46px] px-5 py-2.5 text-sm",
        className
      )}
    >
      <span>{label}</span>
      <ArrowUpRight className="h-4 w-4 shrink-0" />
    </a>
  );
}

