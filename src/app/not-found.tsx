import Link from "next/link";
import PublicLayout from "./(public)/layout";

export default function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <p className="font-mono text-sm font-semibold uppercase tracking-widest text-primary">
          404 — Page Not Found
        </p>
        <h1 className="mt-2 font-serif text-3xl font-bold text-foreground sm:text-4xl">
          This corner has not been swept yet.
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          The guide or review you are looking for may have moved or been updated. Try searching our
          latest vacuum guides below.
        </p>

        <form action="/search" method="GET" className="mx-auto mt-7 flex max-w-md gap-2">
          <input
            type="search"
            name="q"
            placeholder="Search robot vacuums, guides…"
            className="h-11 flex-1 rounded-md border border-input bg-background px-3.5 text-sm"
          />
          <button
            type="submit"
            className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            Search
          </button>
        </form>

        <div className="mt-8">
          <Link href="/" className="text-sm font-semibold text-primary hover:underline">
            ← Back to Sweep Pick Homepage
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}

