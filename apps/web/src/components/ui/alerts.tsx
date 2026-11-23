"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
};

type AlertOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
};

type AlertsApi = {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  alert: (options: AlertOptions) => Promise<void>;
};

type DialogState =
  | {
      kind: "confirm";
      options: ConfirmOptions;
      resolve: (value: boolean) => void;
    }
  | {
      kind: "alert";
      options: AlertOptions;
      resolve: () => void;
    }
  | null;

const AlertsContext = createContext<AlertsApi | null>(null);

export function AlertsProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogState>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setDialog({ kind: "confirm", options, resolve });
    });
  }, []);

  const alert = useCallback((options: AlertOptions) => {
    return new Promise<void>((resolve) => {
      setDialog({ kind: "alert", options, resolve });
    });
  }, []);

  const api = useMemo(() => ({ confirm, alert }), [confirm, alert]);

  function closeConfirm(value: boolean) {
    if (dialog?.kind !== "confirm") return;
    dialog.resolve(value);
    setDialog(null);
  }

  function closeAlert() {
    if (dialog?.kind !== "alert") return;
    dialog.resolve();
    setDialog(null);
  }

  return (
    <AlertsContext.Provider value={api}>
      {children}
      {dialog ? (
        <AlertDialog
          kind={dialog.kind}
          title={dialog.options.title}
          description={dialog.options.description}
          confirmLabel={
            dialog.kind === "confirm"
              ? (dialog.options.confirmLabel ?? "Confirm")
              : (dialog.options.confirmLabel ?? "OK")
          }
          cancelLabel={
            dialog.kind === "confirm"
              ? (dialog.options.cancelLabel ?? "Cancel")
              : undefined
          }
          tone={dialog.kind === "confirm" ? (dialog.options.tone ?? "default") : "default"}
          onConfirm={() => {
            if (dialog.kind === "confirm") closeConfirm(true);
            else closeAlert();
          }}
          onCancel={() => {
            if (dialog.kind === "confirm") closeConfirm(false);
            else closeAlert();
          }}
        />
      ) : null}
    </AlertsContext.Provider>
  );
}

export function useAlerts(): AlertsApi {
  const ctx = useContext(AlertsContext);
  if (!ctx) {
    throw new Error("useAlerts must be used within AlertsProvider");
  }
  return ctx;
}

type AlertDialogProps = {
  kind: "confirm" | "alert";
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone: "default" | "danger";
  onConfirm: () => void;
  onCancel: () => void;
};

function AlertDialog({
  kind,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone,
  onConfirm,
  onCancel,
}: AlertDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    confirmRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Dismiss dialog"
        className="absolute inset-0 bg-[var(--ink)]/45 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className="relative z-10 w-full max-w-md rounded-2xl border border-[var(--line)] bg-white p-5 shadow-[0_24px_60px_-28px_rgba(11,19,32,0.55)]"
      >
        <h2 id={titleId} className="text-lg font-semibold tracking-tight text-[var(--ink)]">
          {title}
        </h2>
        {description ? (
          <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-[var(--ink-soft)]">
            {description}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {kind === "confirm" && cancelLabel ? (
            <Button type="button" variant="outline" size="sm" onClick={onCancel}>
              {cancelLabel}
            </Button>
          ) : null}
          <Button
            ref={confirmRef}
            type="button"
            size="sm"
            variant={tone === "danger" ? "accent" : "default"}
            className={cn(
              tone === "danger" &&
                "bg-[var(--danger)] shadow-[0_12px_28px_-14px_rgba(180,35,24,0.55)] hover:bg-[#9a1d18]",
            )}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
