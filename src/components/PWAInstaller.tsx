"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PWAInstaller() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(true);
  const [dismissed, setDismissed] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const checkStandalone = () => {
      const isWindowStandalone = window.matchMedia("(display-mode: standalone)").matches;
      const isNavigatorStandalone = (navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsStandalone(Boolean(isWindowStandalone || isNavigatorStandalone));
    };

    checkStandalone();

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handler);

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setIsStandalone(true);
    }
    setDeferredPrompt(null);
  };

  if (isStandalone || dismissed || !deferredPrompt) {
    return null;
  }

  return (
    <div className="fixed top-16 left-4 right-4 max-w-md mx-auto z-50 p-3 rounded border border-[var(--accent-amber)] bg-[var(--bg-surface)] shadow-lg flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] flex items-center justify-center shrink-0">
          <Download className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-heading font-semibold text-[var(--text-main)] truncate">
            Install FuelFair PWA
          </p>
          <p className="text-[11px] text-[var(--text-dim)] truncate">
            Add to home screen for instant native carpool access
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleInstall}
          className="px-2.5 py-1 text-xs font-heading font-semibold bg-[var(--accent-amber)] text-black rounded hover:bg-[var(--accent-amber-hover)] transition-colors"
        >
          Install
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="p-1 text-[var(--text-dim)] hover:text-[var(--text-main)]"
          aria-label="Dismiss banner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
