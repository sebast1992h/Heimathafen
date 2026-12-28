"use client";
import { useState, type ReactNode } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import type { Result } from "@/lib/types";
import { useModalClose } from "./Modal";

export function ActionForm({
  action, submitLabel, extra, children, className,
}: {
  action: (fd: FormData) => Promise<Result>;
  submitLabel: string;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const close = useModalClose();
  const [pending, start] = useSafeTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(null);
        start(async () => {
          const r = await action(fd);
          if ("error" in r) setError(r.error);
          else close();
        });
      }}
    >
      {children}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        {extra}
        <button className="btn primary" disabled={pending}>{pending ? "Einen Moment …" : submitLabel}</button>
      </div>
    </form>
  );
}

export function ActionButton({
  action, className = "btn", confirm, keepOpen, children,
}: { action: () => Promise<Result>; className?: string; confirm?: string; keepOpen?: boolean; children: ReactNode }) {
  const close = useModalClose();
  const [pending, start] = useSafeTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          setError(null);
          start(async () => {
            const r = await action();
            if ("error" in r) setError(r.error);
            else if (!keepOpen) close();
          });
        }}
      >
        {children}
      </button>
      {error && <span className="form-error" role="alert">{error}</span>}
    </>
  );
}
