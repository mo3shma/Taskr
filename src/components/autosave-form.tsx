"use client";

import { useEffect, useRef, useState } from "react";

/** Saves on every change (debounced), Notion style. Shows a tiny status. */
export function AutoSaveForm({
  action, children, className, enabled = true,
}: { action: (fd: FormData) => void | Promise<void>; children: React.ReactNode; className?: string; enabled?: boolean }) {
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [state, setState] = useState<"idle" | "dirty" | "saving" | "saved">("idle");

  useEffect(() => {
    const form = ref.current;
    if (!form || !enabled) return;
    const kick = () => {
      setState("dirty");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => form.requestSubmit(), 700);
    };
    form.addEventListener("input", kick);
    form.addEventListener("change", kick);
    form.addEventListener("autosave", kick);
    return () => { form.removeEventListener("input", kick); form.removeEventListener("change", kick); form.removeEventListener("autosave", kick); clearTimeout(timer.current); };
  }, [enabled]);

  return (
    <form
      ref={ref} className={className}
      action={async (fd) => { setState("saving"); await action(fd); setState("saved"); }}
    >
      {children}
      {enabled && (
        <p className="mt-1 h-4 text-xs text-muted" aria-live="polite">
          {state === "dirty" ? "Unsaved changes…" : state === "saving" ? "Saving…" : state === "saved" ? "Saved" : ""}
        </p>
      )}
    </form>
  );
}
