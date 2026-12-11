"use client";

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "gsap";

/** Page enter animation: content fades up, cards/rows/columns stagger in. Skipped when a task modal opens over the page. */
export function Motion({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const path = usePathname();
  const prev = useRef<string | null>(null);

  useLayoutEffect(() => {
    const before = prev.current;
    prev.current = path;
    const el = root.current;
    if (!el) return;
    // task modal (intercepted) changes the URL but not the page behind it
    if (before && /^\/tasks\/[^/]+$/.test(path)) return;
    if (before && /^\/tasks\/[^/]+$/.test(before)) return;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.28, ease: "power2.out", clearProps: "transform,opacity" });
      const items = el.querySelectorAll<HTMLElement>(".brut-card, tbody tr, [data-reveal]");
      if (items.length) {
        gsap.fromTo(
          Array.from(items).slice(0, 60),
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.35, ease: "power2.out", stagger: 0.018, delay: 0.04, clearProps: "transform,opacity" },
        );
      }
    });
    return () => mm.revert();
  }, [path]);

  return <div ref={root}>{children}</div>;
}
