import { SettingsManager } from "@/components/admin/settings-manager";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb } from "@/db";
import { getIndexNowLastPing } from "@/lib/admin-insights";

// The last IndexNow ping is read live from D1 site_meta (raw SQL; shows
// "No ping recorded yet" until that table / first ping exists).
export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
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
    <SettingsManager
      indexNowStatus={
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="font-serif text-xl">IndexNow</CardTitle>
          </CardHeader>
          <CardContent>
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
          </CardContent>
        </Card>
      }
    />
  );
}
