import { Suspense } from "react";
import { SettingsManager } from "@/components/admin/settings-manager";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDb } from "@/db";
import { getIndexNowLastPing } from "@/lib/admin-insights";

// The last IndexNow ping is read live from D1 site_meta (raw SQL; shows
// "No ping recorded yet" until that table / first ping exists). Settings
// forms render immediately; only this status card streams in (real card
// shell + title, skeleton in place of the status line).
export const dynamic = "force-dynamic";

function IndexNowShell({ children }: { children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-serif text-xl">IndexNow</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

async function IndexNowStatusCard() {
  const db = await getDb();
  const ping = await getIndexNowLastPing(db);

  const statusLabel = !ping
    ? null
    : ping.status !== null
      ? `status ${ping.status}${ping.ok === false ? " (failed)" : ""}`
      : ping.ok
        ? "status ok"
        : "status failed";
  const timeLabel =
    ping?.atMs != null
      ? new Date(ping.atMs).toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

  return (
    <IndexNowShell>
      {ping ? (
        <p className="text-sm text-muted-foreground">
          Last IndexNow ping: {timeLabel ?? "time unknown"}
          {ping.url && (
            <>
              {" · "}
              <span className="break-all font-mono text-xs">{ping.url}</span>
            </>
          )}{" "}
          · {statusLabel}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">No ping recorded yet.</p>
      )}
    </IndexNowShell>
  );
}

function IndexNowFallback() {
  return (
    <IndexNowShell>
      <div aria-label="Loading IndexNow status">
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
    </IndexNowShell>
  );
}

export default function AdminSettingsPage() {
  return (
    <SettingsManager
      indexNowStatus={
        <Suspense fallback={<IndexNowFallback />}>
          <IndexNowStatusCard />
        </Suspense>
      }
    />
  );
}
