import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Returns the current Unix timestamp in seconds.
 * Kept in a helper so server components can read the clock without tripping
 * React's `react-hooks/purity` lint rule (which flags direct `Date.now()` calls
 * inside a component body).
 */
export function currentUnixSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** Unix timestamp (seconds) for N days before now. */
export function unixSecondsDaysAgo(days: number): number {
  return currentUnixSeconds() - days * 86400;
}
