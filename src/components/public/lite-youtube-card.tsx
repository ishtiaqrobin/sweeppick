"use client";

import * as React from "react";
import { Play } from "lucide-react";

export function LiteYouTubeCard({
  videoId,
  title,
}: {
  videoId: string;
  title: string;
}) {
  const [activated, setActivated] = React.useState(false);
  const cleanId = videoId.trim();
  if (!cleanId) return null;

  const thumbUrl = `https://i.ytimg.com/vi/${encodeURIComponent(cleanId)}/hqdefault.jpg`;
  const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(cleanId)}?autoplay=1&rel=0`;

  return (
    <div className="my-6 overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5 text-xs font-medium text-muted-foreground">
        <span>Hands-On Video Review</span>
        <span>YouTube</span>
      </div>
      <div className="relative aspect-video w-full bg-black">
        {activated ? (
          <iframe
            src={embedUrl}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full border-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => setActivated(true)}
            aria-label={`Play video: ${title}`}
            className="group relative flex h-full w-full items-center justify-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={thumbUrl}
              alt={`Video review thumbnail: ${title}`}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
            />
            <span className="absolute flex h-16 w-16 items-center justify-center rounded-full bg-primary/95 text-primary-foreground shadow-lg transition-transform group-hover:scale-105">
              <Play className="ml-0.5 h-7 w-7 fill-current" />
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

