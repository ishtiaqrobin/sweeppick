import Link from "next/link";
import { AffiliateSafetyCenter } from "@/components/admin/affiliate-safety-center";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb } from "@/db";
import { getBrokenInternalLinkReport } from "@/lib/admin-insights";

// The broken-link scan reads live D1 content on every visit.
export const dynamic = "force-dynamic";

const BROKEN_LINK_DISPLAY_LIMIT = 50;

export default async function AdminAffiliatePage() {
  const db = await getDb();
  const report = await getBrokenInternalLinkReport(db);
  const shown = report.broken.slice(0, BROKEN_LINK_DISPLAY_LIMIT);

  return (
    <AffiliateSafetyCenter
      brokenLinks={
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="font-serif text-xl">Broken Internal Links</CardTitle>
                <CardDescription>
                  Internal hrefs in published posts that match no post, category, static page or
                  redirect (scanned {report.scannedPosts} published posts).
                </CardDescription>
              </div>
              <Badge variant={report.total > 0 ? "destructive" : "default"}>
                {report.total} broken
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {report.total === 0 ? (
              <p className="text-sm text-muted-foreground">
                No broken internal links found.
              </p>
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
                      <span className="break-all font-mono text-xs text-destructive">
                        {link.href}
                      </span>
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
          </CardContent>
        </Card>
      }
    />
  );
}
