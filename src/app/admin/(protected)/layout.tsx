import { redirect } from "next/navigation";
import { AdminNavbar } from "@/components/admin/admin-navbar";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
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

  return (
    <div className="min-h-screen bg-background">
      {/* Mobile: top block. lg+: fixed full-height w-64 sidebar. */}
      <AdminSidebar userEmail={user.email} />
      {/* Content column offset by the fixed sidebar on lg+. */}
      <div className="flex min-h-screen min-w-0 flex-col lg:pl-64">
        {/* Mobile: sticky in-flow bar. lg+: fixed h-16 navbar (lg:left-64). */}
        <AdminNavbar userEmail={user.email} />
        {/* lg:pt-24 = fixed navbar (h-16) + page padding (p-8). */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8 lg:pt-24">
          {children}
        </main>
      </div>
    </div>
  );
}
