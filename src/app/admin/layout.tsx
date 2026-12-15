import type { Metadata } from "next";
import { AdminToaster } from "@/components/admin/admin-toaster";

export const metadata: Metadata = {
  title: {
    default: "SweepPick Editorial CMS",
    template: "%s | Sweep Pick CMS",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <AdminToaster />
    </>
  );
}

