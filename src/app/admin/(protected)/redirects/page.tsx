import { Suspense } from "react";
import { NotFoundList, NotFoundListFallback } from "@/components/admin/not-found-list";
import { RedirectsManager } from "@/components/admin/redirects-manager";
import { getDb } from "@/db";
import { getRecentNotFound } from "@/lib/admin-insights";

// Recent 404s are read live from D1 (raw SQL; empty until the not_found_log
// migration runs). The manager shell renders immediately; only the 404 list
// streams in behind Suspense with skeleton rows in its card.
export const dynamic = "force-dynamic";

async function RecentNotFound() {
  const db = await getDb();
  const notFound = await getRecentNotFound(db);
  return <NotFoundList initialRows={notFound.rows} unavailable={notFound.unavailable} />;
}

export default function AdminRedirectsPage() {
  return (
    <div className="space-y-6">
      <RedirectsManager />
      <Suspense fallback={<NotFoundListFallback />}>
        <RecentNotFound />
      </Suspense>
    </div>
  );
}
