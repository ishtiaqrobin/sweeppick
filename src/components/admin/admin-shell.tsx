"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { AdminNavbar } from "@/components/admin/admin-navbar";
import { AdminSidebar } from "@/components/admin/admin-sidebar";

/**
 * Client shell holding the mobile drawer state.
 * Desktop (lg+): fixed sidebar + fixed navbar, drawer state irrelevant.
 * Mobile: off-canvas left drawer + backdrop; closes on backdrop click,
 * Escape, nav-link click, and route change.
 */
export function AdminShell({
  userEmail,
  children,
}: {
  userEmail: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();

  // Close on route change (adjust-state-during-render pattern).
  const [prevPathname, setPrevPathname] = React.useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setOpen(false);
  }

  React.useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);

    // Lock page scroll while the drawer is open on mobile only.
    // With `scrollbar-gutter: stable` this causes no layout shift.
    const mq = window.matchMedia("(max-width: 1023.5px)");
    const applyLock = () => {
      document.documentElement.style.overflow = mq.matches ? "hidden" : "";
    };
    applyLock();
    mq.addEventListener("change", applyLock);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      mq.removeEventListener("change", applyLock);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="min-h-screen bg-background">
      {open && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      )}
      <AdminSidebar
        userEmail={userEmail}
        open={open}
        onClose={() => setOpen(false)}
      />
      {/* Content column offset by the fixed sidebar on lg+. */}
      <div className="flex min-h-screen min-w-0 flex-col lg:pl-64">
        <AdminNavbar userEmail={userEmail} onMenuClick={() => setOpen(true)} />
        {/* lg:pt-24 = fixed navbar (h-16) + page padding (p-8). */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8 lg:pt-24">
          {children}
        </main>
      </div>
    </div>
  );
}
