"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Sun, Moon } from "lucide-react";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  const saved = localStorage.getItem("fuelfair_theme");
  if (saved) return saved === "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getServerSnapshot(): boolean {
  return false;
}

export function ThemeToggle() {
  const isDark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMounted(true);
      if (isDark) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [isDark]);

  const toggleTheme = () => {
    const nextDark = !isDark;
    if (nextDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("fuelfair_theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("fuelfair_theme", "light");
    }
    window.dispatchEvent(new Event("storage"));
  };

  if (!mounted) {
    return (
      <div className="w-8 h-8 rounded border border-[var(--border-dim)] flex items-center justify-center opacity-0" />
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle visual theme"
      className="relative flex items-center justify-center w-8 h-8 rounded border border-[var(--border-dim)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors text-[var(--text-dim)] hover:text-[var(--text-main)]"
    >
      {isDark ? <Sun className="w-4 h-4 text-[var(--accent-amber)]" /> : <Moon className="w-4 h-4 text-[var(--accent-teal)]" />}
    </button>
  );
}
