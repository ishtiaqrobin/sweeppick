import Link from "next/link";
import { Award, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { PostRecord } from "@/db/schema";
import { buildPostPath } from "@/lib/routes";

const PREFIX_LABEL: Record<PostRecord["routePrefix"], string> = {
  best: "Top Picks",
  reviews: "Review",
  compare: "Head-to-Head",
  "how-to": "How-To Guide",
  guides: "Guide",
  troubleshooting: "Troubleshooting",
};

export function formatShortDate(unixSeconds?: number | null): string {
  if (!unixSeconds) return "";
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function PostCard({ post }: { post: PostRecord }) {
  const href = buildPostPath({ routePrefix: post.routePrefix, slug: post.slug });

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-md">
      {post.featuredImageUrl ? (
        <Link href={href} className="relative aspect-[16/10] w-full overflow-hidden bg-secondary">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.featuredImageUrl}
            alt={post.featuredImageAlt || post.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>
      ) : (
        <Link
          href={href}
          className="flex aspect-[16/10] w-full items-center justify-center bg-accent/60 px-6 text-center"
        >
          <span className="font-serif text-lg font-semibold text-accent-foreground">
            {PREFIX_LABEL[post.routePrefix]}
          </span>
        </Link>
      )}

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <Badge variant="secondary" className="text-[11px]">
            {PREFIX_LABEL[post.routePrefix]}
          </Badge>
          {post.rating && (
            <span
              className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-primary tabular-nums"
              title="Sweep Pick editorial score — not an Amazon rating"
            >
              <Award className="h-3.5 w-3.5" />
              {post.rating.toFixed(1)}/5
            </span>
          )}
        </div>

        <h3 className="font-serif text-xl font-bold leading-snug text-foreground group-hover:text-primary">
          <Link href={href}>{post.title}</Link>
        </h3>

        {post.excerpt && (
          <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-muted-foreground">
            {post.excerpt}
          </p>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3 text-xs text-muted-foreground">
          <span>Updated {formatShortDate(post.updatedAt)}</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {post.readingTimeMin} min read
          </span>
        </div>
      </div>
    </article>
  );
}

