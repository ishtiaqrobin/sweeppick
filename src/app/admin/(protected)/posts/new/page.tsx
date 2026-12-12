import { PostEditorForm } from "@/components/admin/post-editor-form";
import { getDb } from "@/db";
import { listCategories } from "@/db/queries/categories";

// Admin pages read live D1 data and must never be prerendered at build time.
export const dynamic = "force-dynamic";

export default async function AdminNewPostPage() {
  const db = await getDb();
  const categories = await listCategories(db);

  return <PostEditorForm availableCategories={categories} />;
}

