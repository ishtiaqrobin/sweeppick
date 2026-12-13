import { AdminPageSkeleton } from "@/components/admin/page-skeleton";

export default function Loading() {
  return (
    <AdminPageSkeleton
      title="Cloudflare R2 Media Library"
      subtitle="Zero-egress WebP & original review photography served via media.sweeppick.com."
      variant="list"
    />
  );
}
