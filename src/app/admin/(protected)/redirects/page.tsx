import { NotFoundList } from "@/components/admin/not-found-list";
import { RedirectsManager } from "@/components/admin/redirects-manager";
import { getDb } from "@/db";
import { getRecentNotFound } from "@/lib/admin-insights";

// Recent 404s are read live from D1 (raw SQL; empty until the not_found_log
// migration runs).
export const dynamic = "force-dynamic";

export default async function AdminRedirectsPage() {
  const db = await getDb();
  const notFound = await getRecentNotFound(db);

  return (
    <div className="space-y-6">
      <RedirectsManager />
      <NotFoundList initialRows={notFound.rows} unavailable={notFound.unavailable} />
    </div>
  );
}
