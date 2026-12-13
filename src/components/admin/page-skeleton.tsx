import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level loading state for admin pages (loading.tsx while the server
 * segment streams in). The page heading/subtitle stay REAL text — only
 * the content blocks below (stat cards, list rows, form fields) are
 * skeletons, shaped like the content they replace. No full grey page.
 */
export function AdminPageSkeleton({
  title,
  subtitle,
  variant = "list",
}: {
  title: string;
  subtitle?: string;
  variant?: "dashboard" | "list" | "form";
}) {
  return (
    <div className="space-y-6" aria-label={`Loading ${title}`}>
      <div>
        <h1 className="font-serif text-3xl font-bold text-foreground">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>

      {variant === "dashboard" && (
        <>
          {/* Stat cards: label + big number, like the real KPI cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-3 rounded-xl border border-border bg-card p-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-16" />
                <Skeleton className="h-3.5 w-32" />
              </div>
            ))}
          </div>
          {/* Two content cards with list rows */}
          <div className="grid gap-4 lg:grid-cols-2">
            {Array.from({ length: 2 }).map((_, card) => (
              <div key={card} className="space-y-3 rounded-xl border border-border bg-card p-5">
                <Skeleton className="h-6 w-40" />
                {Array.from({ length: 4 }).map((_, row) => (
                  <Skeleton key={row} className="h-5 w-full" />
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {variant === "list" && (
        <>
          <Skeleton className="h-10 w-full max-w-sm" />
          <div className="divide-y divide-border rounded-xl border border-border bg-card px-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2 py-3">
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-3.5 w-1/3" />
              </div>
            ))}
          </div>
        </>
      )}

      {variant === "form" && (
        <div className="space-y-5 rounded-xl border border-border bg-card p-5">
          <Skeleton className="h-6 w-48" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
          <Skeleton className="h-10 w-36" />
        </div>
      )}
    </div>
  );
}
