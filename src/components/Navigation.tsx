"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Gauge,
  CalendarDays,
  History as HistoryIcon,
  Users,
  Cloud,
  Wifi,
  ChevronDown,
  Check,
  Plus,
  LogOut,
} from "lucide-react";
import { isSupabaseConfigured } from "../lib/supabase";
import { useGroup } from "./GroupProvider";
import TrueFocus from "./TrueFocus";

export function Navigation() {
  const pathname = usePathname();
  const supabaseActive = isSupabaseConfigured();
  const { user, groups, activeGroup, setActiveGroupId, signOut } = useGroup();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const navItems = [
    { label: "Today", href: "/", icon: Gauge },
    { label: "Weekly", href: "/weekly", icon: CalendarDays },
    { label: "History", href: "/history", icon: HistoryIcon },
    { label: "Members", href: "/members", icon: Users },
  ];

  return (
    <>
      <header className="sticky top-3.5 z-40 max-w-4xl mx-auto px-3.5 sm:px-4 w-[calc(100%-1.5rem)] sm:w-full my-3">
        <div className="h-14 px-3 sm:px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/85 backdrop-blur-md shadow-xl flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 group min-w-0">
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
              <span className="text-[10px] font-num tracking-wide text-[var(--text-dim)] uppercase mt-0.5 hidden sm:block">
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

          <div className="flex items-center gap-1.5 shrink-0">
            {activeGroup && (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-heading font-medium border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-main)] hover:border-[var(--accent-amber)] transition-colors max-w-[120px] sm:max-w-[160px]"
                  title={`Active group: ${activeGroup.name}`}
                  aria-expanded={menuOpen}
                >
                  <span className="truncate">{activeGroup.name}</span>
                  <ChevronDown className="w-3 h-3 text-[var(--text-dim)] shrink-0" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl p-1.5 z-50">
                    <div className="px-2.5 py-1.5 text-[10px] font-heading uppercase tracking-wider text-[var(--text-dim)]">
                      Your Groups
                    </div>
                    <div className="flex flex-col gap-0.5 max-h-56 overflow-y-auto">
                      {groups.map((group) => {
                        const isSelected = group.id === activeGroup.id;
                        return (
                          <button
                            key={group.id}
                            type="button"
                            onClick={() => {
                              setActiveGroupId(group.id);
                              setMenuOpen(false);
                            }}
                            className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-heading flex items-center justify-between gap-2 transition-colors ${
                              isSelected
                                ? "bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] font-semibold"
                                : "text-[var(--text-main)] hover:bg-[var(--bg-surface-elevated)]"
                            }`}
                          >
                            <span className="truncate">{group.name}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    {supabaseActive && (
                      <div className="mt-1 pt-1 border-t border-[var(--border-dim)]">
                        <Link
                          href="/onboarding?add=1"
                          onClick={() => setMenuOpen(false)}
                          className="w-full px-2.5 py-2 rounded-xl text-xs font-heading font-medium text-[var(--accent-teal)] hover:bg-[var(--bg-surface-elevated)] flex items-center gap-1.5 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Create or join group
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div
              title={supabaseActive ? "Connected to Supabase Realtime" : "Running in Local Sync mode"}
              className="flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-heading font-medium border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-dim)]"
            >
              {supabaseActive ? (
                <>
                  <Cloud className="w-3 h-3 text-[var(--accent-teal)]" />
                  <span className="hidden lg:inline">Realtime</span>
                </>
              ) : (
                <>
                  <Wifi className="w-3 h-3 text-[var(--accent-amber)]" />
                  <span className="hidden lg:inline">Local Sync</span>
                </>
              )}
            </div>

            {supabaseActive && user && (
              <button
                type="button"
                onClick={() => void signOut()}
                title="Sign out"
                aria-label="Sign out"
                className="flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-heading font-medium border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-dim)] hover:text-[var(--accent-red)] hover:border-[var(--accent-red)]/50 transition-colors"
              >
                <LogOut className="w-3 h-3" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            )}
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
