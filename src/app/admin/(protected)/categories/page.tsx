"use client";

import * as React from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirmDialog } from "@/components/admin/confirm-dialog";

interface CategoryRow {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  sortOrder: number;
  postCount?: number;
}

interface CategoryEditForm {
  name: string;
  slug: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  sortOrder: string;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: string } };
    return data.error?.message || fallback;
  } catch {
    return fallback;
  }
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = React.useState<CategoryRow[]>([]);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [editingId, setEditingId] = React.useState<number | null>(null);
  const [editForm, setEditForm] = React.useState<CategoryEditForm | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [confirm, confirmDialog] = useConfirmDialog();

  const loadCategories = React.useCallback(async () => {
    try {
      const res = await fetch("/api/admin/categories");
      if (res.ok) {
        const data = (await res.json()) as { categories?: CategoryRow[] };
        setCategories(data.categories || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadCategories();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadCategories]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description }),
    });
    if (res.ok) {
      toast.success("Category created.");
      setName("");
      setDescription("");
      await loadCategories();
    } else {
      toast.error(await readError(res, "Failed to create category."));
    }
  }

  function startEdit(cat: CategoryRow) {
    setEditingId(cat.id);
    setEditForm({
      name: cat.name,
      slug: cat.slug,
      description: cat.description || "",
      seoTitle: cat.seoTitle || "",
      seoDescription: cat.seoDescription || "",
      sortOrder: String(cat.sortOrder ?? 0),
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setEditForm(null);
  }

  async function handleSaveEdit(e: React.FormEvent, cat: CategoryRow) {
    e.preventDefault();
    if (!editForm) return;

    const sortOrder = Number(editForm.sortOrder);
    if (!Number.isInteger(sortOrder)) {
      toast.error("Sort order must be a whole number.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: cat.id,
          name: editForm.name.trim(),
          slug: editForm.slug.trim(),
          description: editForm.description.trim() || null,
          seoTitle: editForm.seoTitle.trim() || null,
          seoDescription: editForm.seoDescription.trim() || null,
          sortOrder,
        }),
      });
      if (!res.ok) {
        toast.error(await readError(res, "Failed to update category."));
        return;
      }
      const data = (await res.json()) as { slugChanged?: boolean };
      toast.success(
        data.slugChanged
          ? "Category updated. The old URL now 301-redirects to the new one."
          : "Category updated."
      );
      cancelEdit();
      await loadCategories();
    } catch {
      toast.error("Failed to update category.");
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(cat: CategoryRow) {
    void confirm({
      title: `Delete category "${cat.name}"?`,
      description: `The /category/${cat.slug} hub page will be removed. Posts keep existing but lose this category link.`,
      confirmLabel: "Delete category",
      onConfirm: async () => {
        const res = await fetch(`/api/admin/categories?id=${cat.id}`, { method: "DELETE" });
        if (!res.ok) {
          toast.error(await readError(res, "Failed to delete category."));
          return;
        }
        toast.success("Category removed.");
        if (editingId === cat.id) cancelEdit();
        await loadCategories();
      },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold">Topical Category Hubs</h1>
        <p className="text-sm text-muted-foreground">
          Each category creates a silo archive at /category/[slug] and updates sitemap.xml.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">New Category</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Category Name</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Robot Vacuums for Pet Hair"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Hub Description (SEO Intro)</Label>
              <Textarea
                rows={2}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Reviews and comparisons of…"
              />
            </div>
            <Button type="submit">
              <Plus className="h-4 w-4" />
              <span>Create Category</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Active Categories ({categories.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border text-sm">
            {categories.map((cat) => (
              <div key={cat.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
                      {cat.name}
                      <Badge variant="outline">
                        {cat.postCount ?? 0} post{(cat.postCount ?? 0) === 1 ? "" : "s"}
                      </Badge>
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">/category/{cat.slug}</p>
                    {cat.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {cat.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => (editingId === cat.id ? cancelEdit() : startEdit(cat))}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      {editingId === cat.id ? (
                        <X className="h-3.5 w-3.5" />
                      ) : (
                        <Pencil className="h-3.5 w-3.5" />
                      )}
                      <span>{editingId === cat.id ? "Close" : "Edit"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(cat)}
                      aria-label={`Delete ${cat.name}`}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {editingId === cat.id && editForm && (
                  <form
                    onSubmit={(e) => void handleSaveEdit(e, cat)}
                    className="mt-4 space-y-4 rounded-md border border-border bg-secondary/30 p-4"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor={`cat-name-${cat.id}`}>Name</Label>
                        <Input
                          id={`cat-name-${cat.id}`}
                          required
                          maxLength={100}
                          value={editForm.name}
                          onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`cat-slug-${cat.id}`}>Slug</Label>
                        <Input
                          id={`cat-slug-${cat.id}`}
                          required
                          maxLength={120}
                          value={editForm.slug}
                          onChange={(e) => setEditForm({ ...editForm, slug: e.target.value })}
                          className="font-mono"
                        />
                        <p className="text-xs text-muted-foreground">
                          Changing the slug adds a 301 redirect from /category/{cat.slug} to the
                          new URL.
                        </p>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`cat-description-${cat.id}`}>Description</Label>
                      <Textarea
                        id={`cat-description-${cat.id}`}
                        rows={2}
                        maxLength={500}
                        value={editForm.description}
                        onChange={(e) =>
                          setEditForm({ ...editForm, description: e.target.value })
                        }
                      />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor={`cat-seo-title-${cat.id}`}>SEO Title</Label>
                        <Input
                          id={`cat-seo-title-${cat.id}`}
                          maxLength={120}
                          value={editForm.seoTitle}
                          onChange={(e) =>
                            setEditForm({ ...editForm, seoTitle: e.target.value })
                          }
                          placeholder="Leave blank to use the category name"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`cat-sort-${cat.id}`}>Sort Order</Label>
                        <Input
                          id={`cat-sort-${cat.id}`}
                          type="number"
                          step={1}
                          value={editForm.sortOrder}
                          onChange={(e) =>
                            setEditForm({ ...editForm, sortOrder: e.target.value })
                          }
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`cat-seo-description-${cat.id}`}>SEO Description</Label>
                      <Textarea
                        id={`cat-seo-description-${cat.id}`}
                        rows={2}
                        maxLength={300}
                        value={editForm.seoDescription}
                        onChange={(e) =>
                          setEditForm({ ...editForm, seoDescription: e.target.value })
                        }
                        placeholder="Leave blank to fall back to the description"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <Button type="submit" size="sm" disabled={saving}>
                        {saving ? "Saving…" : "Save changes"}
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={cancelEdit}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            ))}
            {loading &&
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="py-3" aria-hidden="true">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Skeleton className={`h-5 ${i % 2 ? "w-32" : "w-44"}`} />
                        <Skeleton className="h-[22px] w-[64px] rounded-md" />
                      </div>
                      <Skeleton className="h-4 w-36 max-w-full" />
                      <Skeleton className="mt-1 h-4 w-80 max-w-full" />
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <Skeleton className="h-4 w-10" />
                      <Skeleton className="h-4 w-4" />
                    </div>
                  </div>
                </div>
              ))}
            {!loading && categories.length === 0 && (
              <p className="py-6 text-center text-muted-foreground">No categories yet.</p>
            )}
          </div>
        </CardContent>
      </Card>
      {confirmDialog}
    </div>
  );
}
