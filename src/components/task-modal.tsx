"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { gsap } from "gsap";
import { X } from "lucide-react";

/** Task shown over the current page (intercepted route). Animated with GSAP; Esc, backdrop or X closes. */
export function TaskModal({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const overlay = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const closing = useRef(false);

  // Layout effect + inline opacity:0 below: the modal is never painted un-animated, so it cannot flash.
  useLayoutEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: reduce)", () => {
      gsap.set([overlay.current, panel.current], { opacity: 1 });
    });
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(overlay.current, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "power1.out" });
      if (window.matchMedia("(max-width: 639px)").matches) gsap.fromTo(panel.current, { yPercent: 100, opacity: 1 }, { yPercent: 0, duration: 0.35, ease: "power3.out" }); // phone: slide up like a sheet
      else gsap.fromTo(panel.current, { y: 28, scale: 0.985, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.32, ease: "power3.out" });
      const rows = panel.current?.querySelectorAll("form > div > div, section, details");
      if (rows?.length) gsap.fromTo(rows, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: "power2.out", stagger: 0.025, delay: 0.08, clearProps: "transform,opacity" });
    });
    panel.current?.focus();
    return () => { mm.revert(); document.body.style.overflow = prev; };
  }, []);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return router.back();
    if (window.matchMedia("(max-width: 639px)").matches) gsap.to(panel.current, { yPercent: 100, duration: 0.25, ease: "power2.in" });
    else gsap.to(panel.current, { y: 16, scale: 0.99, opacity: 0, duration: 0.18, ease: "power2.in" });
    gsap.to(overlay.current, { opacity: 0, duration: 0.2, onComplete: () => router.back() });
  }, [router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !(e.target as HTMLElement).closest?.("[aria-expanded=true]")) close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  return (
    <div ref={overlay} style={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 sm:items-start sm:px-4 sm:py-[5vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }} role="dialog" aria-modal="true" aria-label="Task">
      <div ref={panel} style={{ opacity: 0 }} tabIndex={-1} className="relative flex w-full max-w-[48rem] flex-col overflow-hidden bg-card shadow-2xl outline-none sm:max-h-[90dvh] sm:rounded-xl sm:border sm:border-ink">
        {/* phone: sticky top bar with a big close button; desktop: floating X */}
        <div className="flex items-center justify-between border-b border-ink/10 px-2 pt-[max(0.25rem,env(safe-area-inset-top))] sm:hidden">
          <button onClick={close} aria-label="Close" className="flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-medium"><X size={20} /> Close</button>
          <span className="pr-3 text-sm text-muted">Task</span>
        </div>
        <button onClick={close} aria-label="Close" className="absolute right-3 top-3 z-10 hidden size-8 items-center justify-center rounded-md text-muted hover:bg-accent sm:flex"><X size={18} /></button>
        <div className="overflow-y-auto px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-4 sm:px-12 sm:pt-12">{children}</div>
      </div>
    </div>
  );
}
