"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Gauge,
  CalendarDays,
  History as HistoryIcon,
  Users,
  Wallet,
  Cloud,
  Wifi,
  ChevronDown,
  Check,
  Plus,
  LogOut,
  User as UserIcon,
} from "lucide-react";
import { isSupabaseConfigured } from "../lib/supabase";
import { useGroup } from "./GroupProvider";

export function Navigation() {
  const pathname = usePathname();
  const supabaseActive = isSupabaseConfigured();
  const { user, profile, groups, activeGroup, setActiveGroupId, signOut } =
    useGroup();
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
    { label: "Payments", href: "/payments", icon: Wallet },
    { label: "History", href: "/history", icon: HistoryIcon },
    { label: "Members", href: "/members", icon: Users },
  ];

  const userDisplayName =
    profile?.full_name ||
    (typeof user?.user_metadata?.full_name === "string" &&
      user.user_metadata.full_name.trim()) ||
    user?.email?.split("@")[0] ||
    "Account";

  const triggerLabel = activeGroup?.name || userDisplayName;

  return (
    <>
      <header
        className="sticky z-40 w-full max-w-5xl mx-auto px-3 sm:px-4 my-3"
        style={{ top: "max(0.75rem, env(safe-area-inset-top, 0px))" }}
      >
        <div className="h-14 px-3 sm:px-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/85 backdrop-blur-md shadow-xl flex items-center justify-between gap-2 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2.5 group shrink-0 whitespace-nowrap"
          >
            <div className="w-8 h-8 rounded-full border border-[var(--border-strong)] bg-[var(--bg-app)] flex items-center justify-center text-[var(--accent-amber)] transition-colors group-hover:border-[var(--accent-amber)] shrink-0">
              <Gauge className="w-4 h-4" />
            </div>
            <div className="flex flex-col justify-center shrink-0 whitespace-nowrap">
              <span className="font-heading text-sm sm:text-base font-extrabold tracking-tight text-[var(--text-main)] leading-none whitespace-nowrap">
                FUEL <span className="text-[var(--accent-amber)]">FAIR</span>
              </span>
              <span className="hidden xl:block text-[10px] font-num tracking-wide text-[var(--text-dim)] uppercase leading-none mt-1 whitespace-nowrap">
                Carpool Fuel Splitter
              </span>
            </div>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-1 lg:gap-1.5 shrink-0"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                  className={`px-2.5 xl:px-3 py-1.5 rounded-xl text-xs font-heading font-medium tracking-wide transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-[var(--bg-surface-elevated)] text-[var(--text-main)] border border-[var(--border-strong)] shadow-sm"
                      : "text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-elevated)]/40"
                  }`}
                >
                  <Icon className="w-4 h-4 xl:w-3.5 xl:h-3.5 shrink-0" />
                  <span className="hidden xl:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="h-9 flex items-center gap-1.5 px-2.5 rounded-full text-xs font-heading font-medium border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-main)] hover:border-[var(--accent-amber)] transition-colors max-w-[148px] sm:max-w-[180px] whitespace-nowrap"
              title={`${triggerLabel} • ${
                supabaseActive ? "Realtime Connected" : "Local Sync"
              }`}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  supabaseActive
                    ? "bg-[var(--accent-teal)]"
                    : "bg-[var(--accent-amber)]"
                }`}
                aria-hidden="true"
              />
              <span className="truncate">{triggerLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-dim)] shrink-0" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl p-2 z-50 flex flex-col gap-1.5"
              >
                <div className="px-2.5 py-2 rounded-xl bg-[var(--bg-app)] border border-[var(--border-dim)] flex flex-col gap-1">
                  {supabaseActive && user ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--accent-amber)] shrink-0">
                        <UserIcon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-heading font-semibold text-[var(--text-main)] truncate">
                          {userDisplayName}
                        </p>
                        {user.email && (
                          <p className="text-[10px] text-[var(--text-dim)] truncate">
                            {user.email}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : null}

                  <div className="flex items-center gap-1.5 text-[11px] font-heading text-[var(--text-dim)] pt-0.5">
                    {supabaseActive ? (
                      <>
                        <Cloud className="w-3.5 h-3.5 text-[var(--accent-teal)] shrink-0" />
                        <span>Supabase Realtime Sync</span>
                      </>
                    ) : (
                      <>
                        <Wifi className="w-3.5 h-3.5 text-[var(--accent-amber)] shrink-0" />
                        <span>Local Sync Mode</span>
                      </>
                    )}
                  </div>
                </div>

                {activeGroup && (
                  <div className="flex flex-col gap-0.5">
                    <div className="px-2.5 py-1 text-[10px] font-heading uppercase tracking-wider text-[var(--text-dim)]">
                      Your Groups
                    </div>
                    <div className="flex flex-col gap-0.5 max-h-48 overflow-y-auto">
                      {groups.map((group) => {
                        const isSelected = group.id === activeGroup.id;
                        return (
                          <button
                            key={group.id}
                            type="button"
                            role="menuitem"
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
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {supabaseActive && (
                  <div className="pt-1 border-t border-[var(--border-dim)] flex flex-col gap-0.5">
                    <Link
                      href="/onboarding?add=1"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="w-full px-2.5 py-2 rounded-xl text-xs font-heading font-medium text-[var(--accent-teal)] hover:bg-[var(--bg-surface-elevated)] flex items-center gap-2 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Create or join group</span>
                    </Link>

                    {user && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          void signOut();
                        }}
                        className="w-full px-2.5 py-2 rounded-xl text-xs font-heading font-medium text-[var(--accent-red)] hover:bg-[var(--accent-red-soft)] flex items-center gap-2 transition-colors text-left"
                      >
                        <LogOut className="w-3.5 h-3.5 shrink-0" />
                        <span>Sign out</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-2xl px-2 pt-1.5"
        style={{
          paddingBottom: "max(0.5rem, env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-colors min-w-0 ${
                  isActive
                    ? "text-[var(--accent-amber)] font-semibold bg-[var(--accent-amber-soft)]"
                    : "text-[var(--text-dim)] hover:text-[var(--text-main)]"
                }`}
              >
                <Icon
                  className={`w-4 h-4 mb-1 shrink-0 ${
                    isActive ? "text-[var(--accent-amber)]" : ""
                  }`}
                />
                <span className="text-[10px] font-heading uppercase tracking-wider truncate max-w-full">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
