"use client";

import * as React from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ConfirmOptions {
  title: string;
  /** Name the item and the consequence, e.g. `Delete "x"? Posts using it…` */
  description: React.ReactNode;
  /** Confirm button label. Defaults to "Delete". */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red destructive confirm button (default true for delete flows). */
  destructive?: boolean;
  /**
   * Optional async action run when confirmed. The dialog shows a loading
   * state and stays open until it settles, then closes. If omitted, the
   * returned promise simply resolves true and the caller runs the action.
   */
  onConfirm?: () => Promise<void> | void;
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

/**
 * Shared confirmation modal for delete/destructive admin actions —
 * replaces window.confirm. Hand-rolled like the editor dialogs/drawer
 * (no Radix Dialog, so no scroll-lock layout shift).
 *
 * Usage:
 *   const [confirm, confirmDialog] = useConfirmDialog();
 *   ...
 *   void confirm({ title, description, onConfirm: async () => { ... } });
 *   ...
 *   return <div>{...}{confirmDialog}</div>;
 */
export function useConfirmDialog(): [
  (options: ConfirmOptions) => Promise<boolean>,
  React.ReactNode,
] {
  const [pending, setPending] = React.useState<PendingConfirm | null>(null);
  const [busy, setBusy] = React.useState(false);

  const confirm = React.useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setPending({ ...options, resolve });
    });
  }, []);

  const close = React.useCallback(
    (confirmed: boolean) => {
      pending?.resolve(confirmed);
      setPending(null);
      setBusy(false);
    },
    [pending]
  );

  React.useEffect(() => {
    if (!pending) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) close(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [pending, busy, close]);

  async function handleConfirm() {
    if (!pending || busy) return;
    if (!pending.onConfirm) {
      close(true);
      return;
    }
    setBusy(true);
    try {
      await pending.onConfirm();
    } finally {
      close(true);
    }
  }

  const dialog = pending ? (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-black/50 p-4 pt-[15vh]"
      role="alertdialog"
      aria-modal="true"
      aria-label={pending.title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) close(false);
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-popover p-5 text-popover-foreground shadow-xl">
        <div className="flex items-start gap-3">
          {pending.destructive !== false && (
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <TriangleAlert className="h-4.5 w-4.5" />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold">{pending.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{pending.description}</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => close(false)}
          >
            {pending.cancelLabel ?? "Cancel"}
          </Button>
          <Button
            type="button"
            variant={pending.destructive === false ? "default" : "destructive"}
            disabled={busy}
            autoFocus
            onClick={() => void handleConfirm()}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{busy ? "Working…" : (pending.confirmLabel ?? "Delete")}</span>
          </Button>
        </div>
      </div>
    </div>
  ) : null;

  return [confirm, dialog];
}
