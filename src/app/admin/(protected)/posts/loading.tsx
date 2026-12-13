import { AdminPageSkeleton } from "@/components/admin/page-skeleton";

export default function Loading() {
  return (
    <AdminPageSkeleton
      title="Posts"
      subtitle="Review drafts from sweeppick-writer, schedule publications, and manage live guides."
      variant="list"
    />
  );
}
