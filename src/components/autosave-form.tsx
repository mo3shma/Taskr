"use client";

import { Fragment, startTransition, useEffect, useRef, useState } from "react";

/** Saves on every change (debounced), Notion style. Shows a tiny status. */
export function AutoSaveForm({
  action, children, className, enabled = true,
}: { action: (fd: FormData) => void | Promise<void | { changed?: boolean }>; children: React.ReactNode; className?: string; enabled?: boolean }) {
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [ver, setVer] = useState(0);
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

  // Autosave uses onSubmit (not the form `action`) because React 19 resets a form after an action completes,
  // which would blank selects and revert fields right after saving.
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!enabled) return;
    if ((e.nativeEvent as SubmitEvent).submitter?.hasAttribute("formaction")) return; // e.g. the Delete button
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setState("saving");
    startTransition(async () => {
      const r = await action(fd);
      setState("saved");
      // an automation changed fields: remount so the form shows the new values
      if (r && typeof r === "object" && r.changed) startTransition(() => setVer((v) => v + 1));
    });
  };

  return (
    <form ref={ref} className={className} action={enabled ? undefined : (action as (fd: FormData) => void | Promise<void>)} onSubmit={onSubmit}>
      <Fragment key={ver}>{children}</Fragment>
      {enabled && (
        <p className="mt-1 h-4 text-xs text-muted" aria-live="polite">
          {state === "dirty" ? "Unsaved changes…" : state === "saving" ? "Saving…" : state === "saved" ? "Saved" : ""}
        </p>
      )}
    </form>
  );
}
