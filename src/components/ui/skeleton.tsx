import { cn } from "@/lib/utils";

/**
 * shadcn-style loading skeleton. Uses bg-secondary/60 (not bg-muted):
 * in this theme muted equals the card colour, so a muted pulse would be
 * invisible on cards.
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-secondary/60", className)}
      {...props}
    />
  );
}

export { Skeleton };
