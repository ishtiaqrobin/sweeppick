"use client";

import * as React from "react";
import { AmazonButton } from "./amazon-button";

export function StickyMobileCTA({
  productName,
  amazonHref,
  asin,
  postId,
}: {
  productName: string;
  amazonHref: string;
  asin?: string;
  postId: number;
}) {
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    function onScroll() {
      const scrolled = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setVisible(docHeight > 300 && scrolled / docHeight >= 0.25);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 p-3 shadow-lg backdrop-blur-md lg:hidden">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            Our Top Pick
          </p>
          <p className="truncate text-sm font-semibold text-foreground">{productName}</p>
        </div>
        <AmazonButton
          href={amazonHref}
          asin={asin}
          postId={postId}
          placement="sticky"
          label="View on Amazon"
          compact
          className="shrink-0 whitespace-nowrap px-3"
        />
      </div>
    </div>
  );
}

export function InlineArticleBody({
  html,
  postId,
}: {
  html: string;
  postId: number;
}) {
  function handleClick(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest("a");
    if (!anchor) return;

    const href = anchor.getAttribute("href") || "";
    if (!/amazon\.(?:com|co\.uk|ca)|amzn\.to/i.test(href)) return;

    const asinMatch = href.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
    try {
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        navigator.sendBeacon(
          "/api/track-click",
          JSON.stringify({
            postId,
            asin: asinMatch?.[1]?.toUpperCase() ?? null,
            placement: "inline",
          })
        );
      }
    } catch {
      // ignore beacon failures
    }
  }

  return (
    <div
      onClick={handleClick}
      className="prose prose-slate dark:prose-invert abw-content max-w-[72ch] prose-headings:scroll-mt-24 prose-headings:font-serif prose-a:text-primary"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

