import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { getServerAdminUser } from "@/lib/api-auth";

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getServerAdminUser();
  if (!user) {
    redirect("/admin/login");
  }

  return <AdminShell userEmail={user.email}>{children}</AdminShell>;
}
