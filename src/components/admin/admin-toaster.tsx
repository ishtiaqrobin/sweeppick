"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  XCircle,
} from "lucide-react";
import { Toaster } from "sonner";
import { useTheme } from "@/components/theme-provider";

/**
 * Admin toasts: bottom-right, one shared background for every status
 * (popover tokens) — only the icon (and its colour) changes by status.
 * No `richColors`, so success/error/warning/info never tint the surface.
 * The bottom offset lifts toasts above the back-to-top button
 * (bottom-6 + h-11 = 68px) so the two never overlap.
 */
export function AdminToaster() {
  const { resolvedTheme } = useTheme();

  return (
    <Toaster
      position="bottom-right"
      offset={{ bottom: 88, right: 24 }}
      theme={resolvedTheme}
      icons={{
        success: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
        error: <XCircle className="h-4 w-4 text-destructive" />,
        warning: <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
        info: <Info className="h-4 w-4 text-primary" />,
        loading: <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            "!bg-popover !text-popover-foreground !border !border-border shadow-md",
          title: "!text-popover-foreground",
          description: "!text-muted-foreground",
          actionButton: "!bg-primary !text-primary-foreground",
          cancelButton: "!bg-secondary !text-secondary-foreground",
          closeButton: "!bg-popover !text-popover-foreground !border-border",
        },
      }}
    />
  );
}
