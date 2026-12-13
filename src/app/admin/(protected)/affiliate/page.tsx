import { Suspense } from "react";
import Link from "next/link";
import { AffiliateSafetyCenter } from "@/components/admin/affiliate-safety-center";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDb } from "@/db";
import { getBrokenInternalLinkReport } from "@/lib/admin-insights";

// The broken-link scan reads live D1 content on every visit. The safety
// center shell/forms render immediately; only this card's report streams in
// (real card shell + title, count 0, skeleton rows shaped like link rows).
export const dynamic = "force-dynamic";

const BROKEN_LINK_DISPLAY_LIMIT = 50;

function BrokenLinksShell({
  scannedPosts,
  total,
  children,
}: {
  scannedPosts: number;
  total: number;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="font-serif text-xl">Broken Internal Links</CardTitle>
            <CardDescription>
              Internal hrefs in published posts that match no post, category, static page or
              redirect (scanned {scannedPosts} published posts).
            </CardDescription>
          </div>
          <Badge variant={total > 0 ? "destructive" : "default"}>{total} broken</Badge>
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

async function BrokenLinksCard() {
  const db = await getDb();
  const report = await getBrokenInternalLinkReport(db);
  const shown = report.broken.slice(0, BROKEN_LINK_DISPLAY_LIMIT);

  return (
    <BrokenLinksShell scannedPosts={report.scannedPosts} total={report.total}>
      {report.total === 0 ? (
        <p className="text-sm text-muted-foreground">No broken internal links found.</p>
      ) : (
        <>
          <div className="divide-y divide-border text-sm">
            {shown.map((link) => (
              <div
                key={`${link.postId}:${link.href}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <Link
                  href={`/admin/posts/${link.postId}`}
                  className="min-w-0 font-medium hover:text-primary"
                >
                  {link.title}
                </Link>
                <span className="break-all font-mono text-xs text-destructive">{link.href}</span>
              </div>
            ))}
          </div>
          {report.total > shown.length && (
            <p className="pt-3 text-xs text-muted-foreground">
              Showing first {shown.length} of {report.total} broken links.
            </p>
          )}
        </>
      )}
    </BrokenLinksShell>
  );
}

function BrokenLinksFallback() {
  return (
    <BrokenLinksShell scannedPosts={0} total={0}>
      <div className="divide-y divide-border text-sm" aria-label="Scanning for broken internal links">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            aria-hidden="true"
          >
            <Skeleton className={`h-5 ${i % 2 ? "w-52" : "w-64"} max-w-full`} />
            <Skeleton className="h-4 w-40 max-w-full" />
          </div>
        ))}
      </div>
    </BrokenLinksShell>
  );
}

export default function AdminAffiliatePage() {
  return (
    <AffiliateSafetyCenter
      brokenLinks={
        <Suspense fallback={<BrokenLinksFallback />}>
          <BrokenLinksCard />
        </Suspense>
      }
    />
  );
}
