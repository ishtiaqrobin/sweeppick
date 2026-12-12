import Link from "next/link";
import { SITE_DEFAULTS } from "@/lib/constants";

/**
 * Visible affiliate disclosure (FTC + Amazon Associates). Rendered near the
 * top of articles and on the homepage; the footer carries it site-wide too.
 */
export function AffiliateDisclosure({
  text = SITE_DEFAULTS.defaultDisclosure,
  className = "",
}: {
  text?: string;
  className?: string;
}) {
  return (
    <div
      className={`rounded-md border border-border bg-card px-3.5 py-2 text-xs leading-relaxed text-muted-foreground ${className}`}
    >
      <strong className="font-semibold text-foreground">Affiliate disclosure:</strong> {text}{" "}
      Prices and availability change on Amazon and are not shown here — check the retailer page
      for current details.{" "}
      <Link href="/affiliate-disclosure" className="font-medium text-primary hover:underline">
        Learn more
      </Link>
      .
    </div>
  );
}
