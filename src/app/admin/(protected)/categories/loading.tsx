import { AdminPageSkeleton } from "@/components/admin/page-skeleton";

export default function Loading() {
  return (
    <AdminPageSkeleton
      title="Topical Category Hubs"
      subtitle="Each category creates a silo archive at /category/[slug] and updates sitemap.xml."
      variant="list"
    />
  );
}
