"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gauge, CalendarDays, History as HistoryIcon, Users, Cloud, Wifi } from "lucide-react";
import { isSupabaseConfigured } from "../lib/supabase";
import TrueFocus from "./TrueFocus";

export function Navigation() {
  const pathname = usePathname();
  const supabaseActive = isSupabaseConfigured();

  const navItems = [
    { label: "Today", href: "/", icon: Gauge },
    { label: "Weekly", href: "/weekly", icon: CalendarDays },
    { label: "History", href: "/history", icon: HistoryIcon },
    { label: "Members", href: "/members", icon: Users },
  ];

  return (
    <>
      <header className="sticky top-3.5 z-40 max-w-4xl mx-auto px-3.5 sm:px-4 w-[calc(100%-1.5rem)] sm:w-full my-3">
        <div className="h-14 px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/85 backdrop-blur-md shadow-xl flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-full border border-[var(--border-strong)] bg-[var(--bg-app)] flex items-center justify-center text-[var(--accent-amber)] transition-colors group-hover:border-[var(--accent-amber)] shrink-0">
              <Gauge className="w-4 h-4" />
            </div>
            <div className="flex flex-col leading-none">
              <TrueFocus
                sentence="FUEL FAIR"
                fontSize="text-sm sm:text-base font-extrabold"
                borderColor="#E5A93B"
                glowColor="rgba(229, 169, 59, 0.7)"
                blurAmount={3}
                animationDuration={0.6}
                pauseBetweenAnimations={1.2}
              />
              <span className="text-[10px] font-num tracking-wide text-[var(--text-dim)] uppercase mt-0.5">
                Carpool Fuel Splitter
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-xl text-xs font-heading font-medium tracking-wide transition-all flex items-center gap-1.5 ${
                    isActive
                      ? "bg-[var(--bg-surface-elevated)] text-[var(--text-main)] border border-[var(--border-strong)] shadow-sm"
                      : "text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-elevated)]/40"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div
              title={supabaseActive ? "Connected to Supabase Realtime" : "Running in Local Sync mode"}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-heading font-medium border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-dim)]"
            >
              {supabaseActive ? (
                <>
                  <Cloud className="w-3 h-3 text-[var(--accent-teal)]" />
                  <span className="hidden sm:inline">Realtime</span>
                </>
              ) : (
                <>
                  <Wifi className="w-3 h-3 text-[var(--accent-amber)]" />
                  <span className="hidden sm:inline">Local Sync</span>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <nav className="md:hidden fixed bottom-3.5 inset-x-3.5 max-w-md mx-auto z-40 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 backdrop-blur-md shadow-2xl px-2 py-1.5">
        <div className="grid grid-cols-4 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-colors ${
                  isActive
                    ? "text-[var(--accent-amber)] font-semibold bg-[var(--accent-amber-soft)]"
                    : "text-[var(--text-dim)] hover:text-[var(--text-main)]"
                }`}
              >
                <Icon className={`w-4 h-4 mb-1 ${isActive ? "text-[var(--accent-amber)]" : ""}`} />
                <span className="text-[10px] font-heading uppercase tracking-wider">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
