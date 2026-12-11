"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Share, X } from "lucide-react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const KEY = "taskr-install-dismissed";
const SNOOZE_DAYS = 30;

function snoozed() {
  try {
    const t = Number(localStorage.getItem(KEY) ?? 0);
    return t > 0 && Date.now() - t < SNOOZE_DAYS * 86400000;
  } catch { return false; }
}

/** Registers the service worker and offers installation: native prompt on Chrome/Edge/Android, a how-to on iOS Safari. */
export function Pwa() {
  const path = usePathname();
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone || snoozed()) return;

    const ua = navigator.userAgent;
    const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome/.test(ua);
    if (iOS) {
      if (!safari) return;
      const t = setTimeout(() => { setIos(true); setOpen(true); }, 3000); // let the page settle first
      return () => clearTimeout(t);
    }

    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent); setOpen(true); };
    const onInstalled = () => { setOpen(false); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  function dismiss() {
    try { localStorage.setItem(KEY, String(Date.now())); } catch {}
    setOpen(false);
  }
  async function install() {
    if (!evt) return;
    await evt.prompt();
    const c = await evt.userChoice;
    if (c.outcome === "dismissed") dismiss(); else setOpen(false);
    setEvt(null);
  }

  if (!open || (!evt && !ios) || path.startsWith("/tasks")) return null;
  return (
    <div role="dialog" aria-label="Install Taskr" className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-4 z-[60] mx-auto flex max-w-md items-start gap-3 rounded-xl border border-ink/20 bg-card p-3 text-sm shadow-xl md:inset-x-auto md:right-4 md:mx-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={40} height={40} className="size-10 rounded-lg" />
      <div className="min-w-0 flex-1">
        <b className="block">Install Taskr</b>
        {ios ? (
          <p className="mt-0.5 text-muted">
            Tap <Share size={14} className="mx-0.5 inline align-text-bottom" /> <b>Share</b>, then <b>Add to Home Screen</b>. It opens like an app, full screen.
          </p>
        ) : (
          <p className="mt-0.5 text-muted">Open it like an app from your desktop or home screen, with its own window.</p>
        )}
        {!ios && (
          <button onClick={install} className="brut-btn mt-2 inline-flex items-center gap-1.5"><Download size={14} /> Install</button>
        )}
      </div>
      <button onClick={dismiss} aria-label="Not now" className="rounded p-1 text-muted hover:bg-accent"><X size={16} /></button>
    </div>
  );
}
