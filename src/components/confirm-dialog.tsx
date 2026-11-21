"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { TriangleAlert } from "lucide-react";

// In-app replacement for window.confirm. Escape or a click on the backdrop cancels;
// focus starts on Cancel so Enter never triggers the destructive action by accident.
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;
  return createPortal(
    <div className="animate-fade fixed inset-0 z-50 grid place-items-center bg-gray-1000/40 p-4" onMouseDown={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        onMouseDown={(e) => e.stopPropagation()}
        className="animate-dialog w-full max-w-sm rounded-lg bg-background-100 p-5 shadow-modal"
      >
        <div className="flex items-start gap-3">
          {danger && (
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-red-100 text-red-900" aria-hidden>
              <TriangleAlert size={17} />
            </span>
          )}
          <div className="min-w-0">
            <h2 id="confirm-title" className="text-heading-16">
              {title}
            </h2>
            <div id="confirm-message" className="mt-1 text-copy-13 text-gray-900">
              {message}
            </div>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="inline-flex h-9 cursor-pointer items-center rounded-sm bg-background-100 px-4 text-button-14 shadow-border hover:bg-gray-100"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`inline-flex h-9 cursor-pointer items-center rounded-sm px-4 text-button-14 text-background-100 ${
              danger ? "bg-red-700 hover:bg-red-900" : "bg-gray-1000 hover:bg-gray-1000/85"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
