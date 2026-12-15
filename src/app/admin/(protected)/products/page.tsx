"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirmDialog } from "@/components/admin/confirm-dialog";
import { ProductImageField } from "@/components/admin/product-image-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DOCK_FUNCTIONS, FLOOR_TYPES, MOP_TYPES, NAVIGATION_TYPES } from "@/lib/constants";

interface ManualProductRow {
  asin: string;
  title: string;
  brand: string | null;
  model: string | null;
  imageUrl: string | null;
  ourRating: number | null;
  bestFor: string | null;
}

/** Radix Select forbids value=""; sentinel for "no selection" (maps back to ""). */
const NONE_VALUE = "__none__";

function numOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function lines(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export default function AdminManualProductsPage() {
  const [items, setItems] = React.useState<ManualProductRow[]>([]);
  const [form, setForm] = React.useState({
    asin: "",
    asinUk: "",
    asinCa: "",
    title: "",
    brand: "",
    model: "",
    imageUrl: "",
    imageAlt: "",
    suctionPa: "",
    navigationType: "",
    obstacleAvoidance: "",
    mopType: "",
    batteryMinutes: "",
    dustbinMl: "",
    waterTankMl: "",
    heightCm: "",
    noiseDb: "",
    petHairSuitability: "",
    appVoiceSupport: "",
    ourRating: "",
    bestFor: "",
    ourVerdict: "",
    pros: "",
    cons: "",
  });
  const [dockFunctions, setDockFunctions] = React.useState<string[]>([]);
  const [floorTypes, setFloorTypes] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [confirm, confirmDialog] = useConfirmDialog();

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const setSelectValue =
    (key: "navigationType" | "mopType") => (value: string) =>
      setForm((prev) => ({ ...prev, [key]: value === NONE_VALUE ? "" : value }));

  const toggle = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    value: string
  ) => setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const loadProducts = React.useCallback(async () => {
    try {
      const res = await fetch("/api/admin/products");
      if (res.ok) {
        const data = (await res.json()) as { products?: ManualProductRow[] };
        setItems(data.products || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadProducts();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadProducts]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          asin: form.asin.trim().toUpperCase(),
          asinUk: form.asinUk.trim().toUpperCase() || null,
          asinCa: form.asinCa.trim().toUpperCase() || null,
          title: form.title.trim(),
          brand: form.brand.trim() || null,
          model: form.model.trim() || null,
          imageUrl: form.imageUrl.trim() || null,
          imageAlt: form.imageAlt.trim() || null,
          suctionPa: numOrNull(form.suctionPa),
          navigationType: form.navigationType || null,
          obstacleAvoidance: form.obstacleAvoidance.trim() || null,
          mopType: form.mopType || null,
          dockFunctions,
          batteryMinutes: numOrNull(form.batteryMinutes),
          dustbinMl: numOrNull(form.dustbinMl),
          waterTankMl: numOrNull(form.waterTankMl),
          heightCm: numOrNull(form.heightCm),
          noiseDb: numOrNull(form.noiseDb),
          floorTypes,
          petHairSuitability: form.petHairSuitability.trim() || null,
          appVoiceSupport: form.appVoiceSupport.trim() || null,
          ourRating: numOrNull(form.ourRating),
          bestFor: form.bestFor.trim() || null,
          ourVerdict: form.ourVerdict.trim() || null,
          pros: lines(form.pros),
          cons: lines(form.cons),
        }),
      });
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        toast.error(data.error?.message || "Failed to save product.");
      } else {
        toast.success("Product saved.");
        setForm((prev) => ({ ...prev, asin: "", asinUk: "", asinCa: "", title: "", imageUrl: "", imageAlt: "", ourVerdict: "", pros: "", cons: "" }));
        setDockFunctions([]);
        setFloorTypes([]);
        await loadProducts();
      }
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(item: ManualProductRow) {
    void confirm({
      title: "Delete this product?",
      description: `"${item.title}" (${item.asin}) will be removed from the catalog. Posts already using it keep their copied product data.`,
      confirmLabel: "Delete product",
      onConfirm: async () => {
        const res = await fetch(
          `/api/admin/products?asin=${encodeURIComponent(item.asin)}`,
          { method: "DELETE" }
        );
        if (!res.ok) {
          toast.error("Failed to delete product.");
          return;
        }
        toast.success("Deleted product.");
        await loadProducts();
      },
    });
  }

  const PAGE_SIZE = 20;
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const paged = items.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold">Vacuum Product Catalog</h1>
        <p className="text-sm text-muted-foreground">
          Manual product records (no Amazon Creators API): your own R2 images, verified vacuum
          specs, and Sweep Pick editorial scores. No prices and no Amazon star ratings are stored
          or shown.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Add or Update Vacuum</CardTitle>
          <CardDescription>Entering an existing US ASIN updates its record.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label>ASIN — US (10 chars)</Label>
                <Input required value={form.asin} onChange={(e) => setForm((p) => ({ ...p, asin: e.target.value.toUpperCase() }))} placeholder="B0XXXXXXXX" className="font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label>ASIN — UK (optional)</Label>
                <Input value={form.asinUk} onChange={(e) => setForm((p) => ({ ...p, asinUk: e.target.value.toUpperCase() }))} placeholder="B0XXXXXXXX" className="font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label>ASIN — CA (optional)</Label>
                <Input value={form.asinCa} onChange={(e) => setForm((p) => ({ ...p, asinCa: e.target.value.toUpperCase() }))} placeholder="B0XXXXXXXX" className="font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label>Brand</Label>
                <Input value={form.brand} onChange={set("brand")} placeholder="e.g. Roborock" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Product Title</Label>
                <Input required value={form.title} onChange={set("title")} placeholder="Brand Model Robot Vacuum with Self-Empty Dock" />
              </div>
              <div className="space-y-1.5">
                <Label>Model</Label>
                <Input value={form.model} onChange={set("model")} placeholder="e.g. Qrevo S" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Suction (Pa)</Label>
                <Input type="number" min="0" value={form.suctionPa} onChange={set("suctionPa")} placeholder="7000" />
              </div>
              <div className="space-y-1.5">
                <Label>Navigation</Label>
                <Select
                  value={form.navigationType || NONE_VALUE}
                  onValueChange={setSelectValue("navigationType")}
                >
                  <SelectTrigger aria-label="Navigation">
                    <SelectValue placeholder="— select —" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>— select —</SelectItem>
                    {NAVIGATION_TYPES.map((n) => (
                      <SelectItem key={n} value={n}>{n}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Obstacle Avoidance</Label>
                <Input value={form.obstacleAvoidance} onChange={set("obstacleAvoidance")} placeholder="e.g. structured light + camera" />
              </div>
              <div className="space-y-1.5">
                <Label>Mop Type</Label>
                <Select
                  value={form.mopType || NONE_VALUE}
                  onValueChange={setSelectValue("mopType")}
                >
                  <SelectTrigger aria-label="Mop Type">
                    <SelectValue placeholder="— select —" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>— select —</SelectItem>
                    {MOP_TYPES.map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-5">
              <div className="space-y-1.5">
                <Label>Battery (minutes)</Label>
                <Input type="number" min="0" value={form.batteryMinutes} onChange={set("batteryMinutes")} placeholder="180" />
              </div>
              <div className="space-y-1.5">
                <Label>Dustbin (ml)</Label>
                <Input type="number" min="0" value={form.dustbinMl} onChange={set("dustbinMl")} placeholder="350" />
              </div>
              <div className="space-y-1.5">
                <Label>Water Tank (ml)</Label>
                <Input type="number" min="0" value={form.waterTankMl} onChange={set("waterTankMl")} placeholder="200" />
              </div>
              <div className="space-y-1.5">
                <Label>Height (cm)</Label>
                <Input type="number" step="0.1" min="0" value={form.heightCm} onChange={set("heightCm")} placeholder="9.6" />
              </div>
              <div className="space-y-1.5">
                <Label>Noise (dB)</Label>
                <Input type="number" min="0" value={form.noiseDb} onChange={set("noiseDb")} placeholder="65" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Dock Functions</legend>
                <div className="flex flex-wrap gap-3 text-sm">
                  {DOCK_FUNCTIONS.map((fn) => (
                    <label key={fn} className="flex items-center gap-1.5">
                      <input type="checkbox" checked={dockFunctions.includes(fn)} onChange={() => toggle(dockFunctions, setDockFunctions, fn)} />
                      {fn}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Floor Types</legend>
                <div className="flex flex-wrap gap-3 text-sm">
                  {FLOOR_TYPES.map((ft) => (
                    <label key={ft} className="flex items-center gap-1.5">
                      <input type="checkbox" checked={floorTypes.includes(ft)} onChange={() => toggle(floorTypes, setFloorTypes, ft)} />
                      {ft}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Pet-Hair Suitability</Label>
                <Input value={form.petHairSuitability} onChange={set("petHairSuitability")} placeholder="e.g. excellent — dual rubber brush" />
              </div>
              <div className="space-y-1.5">
                <Label>App / Voice Support</Label>
                <Input value={form.appVoiceSupport} onChange={set("appVoiceSupport")} placeholder="e.g. app maps, Alexa, Google" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Product Image (own R2 / illustrative)</Label>
              <ProductImageField
                imageUrl={form.imageUrl || null}
                imageAlt={form.imageAlt || null}
                altFallback={form.title}
                onChange={(patch) =>
                  setForm((prev) => ({
                    ...prev,
                    imageUrl: patch.imageUrl || "",
                    imageAlt: patch.imageAlt || "",
                  }))
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Award / Best For</Label>
                <Input value={form.bestFor} onChange={set("bestFor")} placeholder="Best Overall" />
              </div>
              <div className="space-y-1.5">
                <Label>Sweep Pick Editorial Score (1–5, not an Amazon rating)</Label>
                <Input type="number" step="0.1" min="1" max="5" value={form.ourRating} onChange={set("ourRating")} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Editorial Verdict</Label>
              <Textarea rows={2} value={form.ourVerdict} onChange={set("ourVerdict")} placeholder="Spec-verified editorial verdict…" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Pros (one per line)</Label>
                <Textarea rows={3} value={form.pros} onChange={set("pros")} />
              </div>
              <div className="space-y-1.5">
                <Label>Cons (one per line)</Label>
                <Textarea rows={3} value={form.cons} onChange={set("cons")} />
              </div>
            </div>

            <Button type="submit" disabled={saving}>
              <Plus className="h-4 w-4" />
              <span>{saving ? "Saving…" : "Save Product"}</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">Saved Products ({items.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border text-sm">
            {loading &&
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between py-3" aria-hidden="true">
                  <div className="flex min-w-0 items-center">
                    <Skeleton className="mr-2.5 h-[22px] w-[76px] shrink-0 rounded" />
                    <Skeleton className={`h-5 ${i % 2 ? "w-56" : "w-72"} max-w-full`} />
                  </div>
                  <Skeleton className="h-4 w-4 shrink-0" />
                </div>
              ))}
            {!loading && items.length === 0 && (
              <p className="py-6 text-center text-muted-foreground">
                No products in the catalog yet.
              </p>
            )}
            {paged.map((item) => (
              <div key={item.asin} className="flex items-center justify-between py-3">
                <div className="flex min-w-0 items-center">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.imageUrl} alt="" loading="lazy" className="mr-2.5 h-10 w-14 shrink-0 rounded border border-border bg-secondary object-cover" />
                  ) : null}
                  <span className="mr-2.5 rounded bg-secondary px-2 py-0.5 font-mono text-xs font-semibold">
                    {item.asin}
                  </span>
                  <span className="font-semibold">{item.title}</span>
                  {item.bestFor && (
                    <span className="ml-2 text-xs text-primary">· {item.bestFor}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(item)}
                  className="text-muted-foreground hover:text-destructive"
                  aria-label={`Delete ${item.title}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <Pagination
            page={currentPage}
            pageSize={PAGE_SIZE}
            totalItems={items.length}
            onPageChange={setPage}
            itemLabel="products"
            className="mt-4"
          />
        </CardContent>
      </Card>
      {confirmDialog}
    </div>
  );
}
