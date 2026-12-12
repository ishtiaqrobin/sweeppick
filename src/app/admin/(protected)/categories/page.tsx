"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";

interface CategoryRow {
  id: number;
  name: string;
  slug: string;
  description: string | null;
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = React.useState<CategoryRow[]>([]);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");

  const loadCategories = React.useCallback(async () => {
    const res = await fetch("/api/admin/categories");
    if (res.ok) {
      const data = (await res.json()) as { categories?: CategoryRow[] };
      setCategories(data.categories || []);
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
      toast.error("Failed to create category.");
    }
  }

  async function handleDelete(id: number) {
    await fetch(`/api/admin/categories?id=${id}`, { method: "DELETE" });
    toast.success("Category removed.");
    await loadCategories();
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
                placeholder="Pour-Over Brewers"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Hub Description (SEO Intro)</Label>
              <Textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Hands-on reviews and comparisons of…"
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
              <div key={cat.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-semibold text-foreground">{cat.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">/category/{cat.slug}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(cat.id)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
