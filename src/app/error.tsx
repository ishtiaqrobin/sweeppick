"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <h2 className="font-serif text-2xl font-bold text-foreground">
        Something went wrong loading this page
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Please try refreshing or returning to the homepage.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground"
      >
        Try Again
      </button>
    </div>
  );
}

