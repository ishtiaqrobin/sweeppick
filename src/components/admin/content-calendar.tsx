"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  addMonths,
  buildMonthGrid,
  calendarPlacementUnix,
  dayKey,
  rescheduleUnix,
} from "@/lib/calendar";
import { cn } from "@/lib/utils";

interface CalendarPost {
  id: number;
  title: string;
  status: "draft" | "scheduled" | "published" | "archived";
  publishedAt: number | null;
  createdAt?: number | null;
  updatedAt?: number | null;
}

const STATUS_STYLES: Record<string, string> = {
  published: "bg-primary text-primary-foreground",
  scheduled: "bg-secondary text-secondary-foreground border border-border",
  draft: "bg-background text-muted-foreground border border-dashed border-border",
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Content calendar: month grid of published/scheduled posts by date,
 * unscheduled drafts beside it. Drag a post to another day to reschedule
 * (drafts become scheduled; moving a published post asks first).
 * Heading/controls/weekday header are always real; skeleton only fills
 * the day cells + draft list while data loads.
 */
export function ContentCalendar() {
  const [month, setMonth] = React.useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [posts, setPosts] = React.useState<CalendarPost[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [dragPostId, setDragPostId] = React.useState<number | null>(null);
  const [dropKey, setDropKey] = React.useState<string | null>(null);
  const [confirm, confirmDialog] = useConfirmDialog();

  const grid = React.useMemo(() => buildMonthGrid(month), [month]);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const from = Math.floor(grid[0].date.getTime() / 1000);
      const to = Math.floor(grid[41].date.getTime() / 1000) + 24 * 60 * 60 - 1;
      const res = await fetch(`/api/admin/posts?from=${from}&to=${to}&limit=500`);
      if (res.ok) {
        const data = (await res.json()) as { posts?: CalendarPost[] };
        setPosts((data.posts ?? []).filter((p) => p.status !== "archived"));
      } else {
        toast.error("Could not load calendar posts.");
      }
    } finally {
      setLoading(false);
    }
  }, [grid]);

  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void load();
    });
    return () => cancelAnimationFrame(frame);
  }, [load]);

  const byDay = React.useMemo(() => {
    const map = new Map<string, CalendarPost[]>();
    for (const post of posts) {
      // Dateless legacy published posts fall back to createdAt/updatedAt.
      const placement = calendarPlacementUnix(post);
      if (!placement || post.status === "draft") continue;
      const key = dayKey(new Date(placement * 1000));
      map.set(key, [...(map.get(key) ?? []), post]);
    }
    return map;
  }, [posts]);

  const unscheduledDrafts = posts.filter((p) => p.status === "draft");

  async function applyReschedule(post: CalendarPost, targetKey: string) {
    const publishedAt = rescheduleUnix(targetKey, calendarPlacementUnix(post));
    const status = post.status === "draft" ? "scheduled" : post.status;
    const previous = posts;
    setPosts((current) =>
      current.map((p) => (p.id === post.id ? { ...p, publishedAt, status } : p))
    );
    const res = await fetch(`/api/admin/posts/${post.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publishedAt, status }),
    });
    if (!res.ok) {
      setPosts(previous);
      toast.error(`Could not reschedule "${post.title}".`);
      return;
    }
    toast.success(
      post.status === "draft"
        ? `"${post.title}" scheduled for ${targetKey}.`
        : `"${post.title}" moved to ${targetKey}.`
    );
  }

  function handleDrop(targetKey: string) {
    setDropKey(null);
    const post = posts.find((p) => p.id === dragPostId);
    setDragPostId(null);
    if (!post) return;
    const placement = calendarPlacementUnix(post);
    if (placement && dayKey(new Date(placement * 1000)) === targetKey) return;

    if (post.status === "published") {
      void confirm({
        title: `Change publish date of "${post.title}"?`,
        description: `This post is already published. Moving it to ${targetKey} changes its public publish date (URL stays the same).`,
        confirmLabel: "Move post",
        destructive: false,
        onConfirm: () => applyReschedule(post, targetKey),
      });
      return;
    }
    void applyReschedule(post, targetKey);
  }

  function postChip(post: CalendarPost) {
    return (
      <Link
        key={post.id}
        href={`/admin/posts/${post.id}`}
        draggable
        onDragStart={(e) => {
          setDragPostId(post.id);
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", String(post.id));
        }}
        onDragEnd={() => {
          setDragPostId(null);
          setDropKey(null);
        }}
        title={`${post.title} (${post.status}) — drag to reschedule`}
        className={cn(
          "block cursor-grab truncate rounded px-1.5 py-1 text-[11px] font-medium leading-tight active:cursor-grabbing",
          STATUS_STYLES[post.status] ?? STATUS_STYLES.draft,
          dragPostId === post.id && "opacity-50"
        )}
      >
        {post.title}
      </Link>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold">Content Calendar</h1>
          <p className="text-sm text-muted-foreground">
            Drag a post to another day to reschedule. Drafts dragged onto a day
            become scheduled (09:00).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setMonth((m) => addMonths(m, -1))} aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-36 text-center font-serif text-lg font-bold">
            {month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => setMonth((m) => addMonths(m, 1))} aria-label="Next month">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const now = new Date();
              setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
            }}
          >
            Today
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        {(["published", "scheduled", "draft"] as const).map((status) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <span className={cn("inline-block h-3 w-3 rounded", STATUS_STYLES[status])} />
            <span className="capitalize">{status}</span>
          </span>
        ))}
        <span>({loading ? 0 : posts.length} posts in view)</span>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <Card>
          <CardContent className="p-0">
            <div className="grid grid-cols-7 border-b border-border">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="px-2 py-2 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7" aria-label={loading ? "Loading calendar" : undefined}>
              {grid.map((day, i) => (
                <div
                  key={day.key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setDropKey(day.key);
                  }}
                  onDragLeave={() => setDropKey((k) => (k === day.key ? null : k))}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDrop(day.key);
                  }}
                  className={cn(
                    "min-h-24 space-y-1 border-border p-1.5",
                    i % 7 !== 6 && "border-r",
                    i < 35 && "border-b",
                    !day.inMonth && "bg-secondary/40",
                    dropKey === day.key && "bg-accent"
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                      day.isToday
                        ? "bg-primary text-primary-foreground"
                        : day.inMonth
                          ? "text-foreground"
                          : "text-muted-foreground"
                    )}
                  >
                    {day.date.getDate()}
                  </span>
                  {loading ? (
                    i % 5 === 2 ? (
                      <Skeleton className="h-5 w-full rounded" aria-hidden="true" />
                    ) : null
                  ) : (
                    (byDay.get(day.key) ?? []).map(postChip)
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="font-serif text-lg">
              Unscheduled Drafts ({loading ? 0 : unscheduledDrafts.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2" aria-label="Loading drafts">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className={`h-6 rounded ${i === 1 ? "w-4/5" : "w-full"}`} />
                ))}
              </div>
            ) : unscheduledDrafts.length > 0 ? (
              <div className="space-y-1.5">{unscheduledDrafts.map(postChip)}</div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No drafts waiting. New drafts appear here until scheduled.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
      {confirmDialog}
    </div>
  );
}
