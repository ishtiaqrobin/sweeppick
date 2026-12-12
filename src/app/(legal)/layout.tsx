import PublicLayout from "../(public)/layout";

export default function LegalGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="prose prose-slate dark:prose-invert max-w-none prose-headings:font-serif">
          {children}
        </div>
      </div>
    </PublicLayout>
  );
}

