"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Navigation } from "../../components/Navigation";
import { useGroup } from "../../components/GroupProvider";
import { DayEditorModal } from "../../components/DayEditorModal";
import {
  fetchMembers,
  fetchAttendanceForRange,
  fetchDailyTotals,
  subscribeToRealtimeUpdates,
  fetchWeekPaidStatus,
  setWeekMemberPaid,
} from "../../lib/store";
import { Member, DailyAttendance, DailyTotals } from "../../lib/types";
import {
  getTodayInIST,
  getMondayOfWeek,
  getWeekDays,
  formatWeekLabel,
  formatDateDisplay,
} from "../../lib/dateUtils";
import { canEditDay } from "../../lib/authUtils";
import { aggregateWeekAttendance, AggregatedWeekResult } from "../../lib/calculations";
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Check,
  Fuel,
  UserPlus,
  Edit2,
} from "lucide-react";

export default function WeeklyPage() {
  const { activeGroup, activeGroupId } = useGroup();
  const [todayIST] = useState(() => getTodayInIST());
  const [currentMonday] = useState(() => getMondayOfWeek(todayIST));
  const [members, setMembers] = useState<Member[]>([]);
  const [attendances, setAttendances] = useState<DailyAttendance[]>([]);
  const [totalsMap, setTotalsMap] = useState<Record<string, DailyTotals>>({});
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [paidStatus, setPaidStatus] = useState<Record<string, boolean>>({});
  const [editingDate, setEditingDate] = useState<string | null>(null);

  const loadData = useCallback(async (groupId: string) => {
    try {
      const days = getWeekDays(currentMonday);
      const start = days[0];
      const end = days[days.length - 1];

      const [membersList, weekAtt, totals, paid] = await Promise.all([
        fetchMembers(groupId),
        fetchAttendanceForRange(groupId, start, end),
        fetchDailyTotals(groupId, days),
        fetchWeekPaidStatus(groupId, currentMonday),
      ]);

      setMembers(membersList);
      setAttendances(weekAtt);
      setTotalsMap(totals);
      setPaidStatus(paid);
    } catch {}
  }, [currentMonday]);

  useEffect(() => {
    if (!activeGroupId) return;
    const timer = setTimeout(() => {
      void loadData(activeGroupId);
    }, 0);

    const unsubscribe = subscribeToRealtimeUpdates(activeGroupId, () => {
      void loadData(activeGroupId);
    });

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [activeGroupId, loadData]);

  const summary: AggregatedWeekResult = aggregateWeekAttendance(
    currentMonday,
    members,
    attendances,
    totalsMap
  );

  const togglePaid = (memberId: string, memberName: string) => {
    if (!activeGroupId) return;
    const isCurrentlyPaid = !!(paidStatus[memberId] || paidStatus[memberName.trim().toLowerCase()]);
    const nextState = !isCurrentlyPaid;
    setWeekMemberPaid(activeGroupId, currentMonday, memberId, nextState, memberName);
    setPaidStatus((prev) => ({
      ...prev,
      [memberId]: nextState,
      [memberName.trim().toLowerCase()]: nextState,
    }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent">
      <Navigation />

      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-6 pb-mobile-nav flex flex-col gap-4">
        <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-xl flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-[var(--border-dim)] pb-3">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[var(--accent-amber)]" />
              <span className="text-xs font-heading uppercase tracking-widest text-[var(--accent-amber)]">
                Current Week
              </span>
            </div>
            <span className="text-xs font-num font-semibold text-[var(--text-main)]">
              {formatWeekLabel(summary.weekStart, summary.weekEnd)}
            </span>
          </div>

          <div className="flex items-baseline justify-between pt-1">
            <div>
              <p className="text-xs font-heading uppercase text-[var(--text-dim)]">
                TOTAL WEEK FUEL SPENT
              </p>
              <div className="flex items-baseline gap-1 font-num text-[var(--text-main)] mt-1">
                <span className="text-2xl font-normal text-[var(--text-dim)]">₹</span>
                <span className="text-4xl sm:text-5xl font-extrabold tracking-tight">
                  {summary.grandTotal.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="w-10 h-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-app)] flex items-center justify-center text-[var(--accent-amber)]">
              <Fuel className="w-5 h-5" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="w-full mt-2 py-2.5 px-3.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-surface-elevated)]/60 hover:border-[var(--accent-amber)] text-xs font-heading font-semibold text-[var(--text-main)] flex items-center justify-between transition-colors"
          >
            <span>Divided Member Shares ({summary.members.length})</span>
            {isOpen ? (
              <ChevronUp className="w-4 h-4 text-[var(--accent-amber)]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[var(--text-dim)]" />
            )}
          </button>

          {isOpen && (
            <div className="flex flex-col gap-2.5 pt-1">
              {summary.members.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-dim)] border border-dashed border-[var(--border-dim)] rounded-xl flex flex-col items-center gap-2">
                  <span>No active members added yet</span>
                  <Link
                    href="/members"
                    className="text-[var(--accent-amber)] font-heading font-semibold hover:underline flex items-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Add members
                  </Link>
                </div>
              ) : (
                summary.members.map((item) => {
                  const isPaid = !!(
                    paidStatus[item.memberId] ||
                    paidStatus[item.memberName.trim().toLowerCase()]
                  );
                  const amount = item.totalOwed;

                  return (
                    <div
                      key={item.memberId}
                      className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                        isPaid
                          ? "border-[var(--accent-teal)]/40 bg-[var(--bg-app)]"
                          : "border-[var(--border-dim)] bg-[var(--bg-surface-elevated)]/30"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-heading font-bold shrink-0 border ${
                            isPaid
                              ? "bg-[var(--accent-teal-soft)] border-[var(--accent-teal)] text-[var(--accent-teal)]"
                              : "bg-[var(--bg-surface-elevated)] border-[var(--border-strong)] text-[var(--text-main)]"
                          }`}
                        >
                          {item.memberName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-heading font-semibold text-sm text-[var(--text-main)] truncate">
                              {item.memberName}
                            </span>
                            {item.isCarOwner && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border border-[var(--accent-amber)]/20">
                                Owner
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-num font-bold text-[var(--accent-amber)]">
                            ₹{amount.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => togglePaid(item.memberId, item.memberName)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-heading font-medium flex items-center gap-1.5 transition-colors shrink-0 ${
                          isPaid
                            ? "border-[var(--accent-teal)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal)] font-semibold"
                            : "border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-dim)] hover:border-[var(--border-strong)] hover:text-[var(--text-main)]"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-md flex items-center justify-center border transition-colors ${
                            isPaid
                              ? "border-[var(--accent-teal)] bg-[var(--accent-teal)] text-black"
                              : "border-[var(--text-dim)]/40 bg-transparent"
                          }`}
                        >
                          {isPaid && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <span>{isPaid ? "Paid" : "Mark Paid"}</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          <div className="pt-3 border-t border-[var(--border-dim)] flex flex-col gap-2">
            <span className="text-[11px] font-heading uppercase tracking-wider text-[var(--text-dim)]">
              Daily Logs (Mon – Sun)
            </span>
            <div className="flex flex-col gap-1.5">
              {summary.days.map((dayStr) => {
                const dayTotal = totalsMap[dayStr];
                const editable = canEditDay(activeGroup?.role, dayStr, todayIST);
                return (
                  <div
                    key={dayStr}
                    className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)]/70 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-heading font-semibold text-[var(--text-main)]">
                          {formatDateDisplay(dayStr)}
                        </span>
                        {dayTotal?.is_holiday && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-heading uppercase bg-[var(--border-dim)] text-[var(--text-dim)]">
                            Holiday
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-dim)] flex flex-wrap items-center gap-x-2">
                        <span>
                          {dayTotal
                            ? dayTotal.is_holiday
                              ? "₹0.00"
                              : `₹${Number(dayTotal.total_cost).toFixed(2)} • ${dayTotal.present_count} present`
                            : "No log"}
                        </span>
                        {dayTotal?.updated_by_name && (
                          <span>• Last edited by {dayTotal.updated_by_name}</span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!editable}
                      title={
                        editable
                          ? "Edit attendance or fuel for this day"
                          : "Only group owner or admin can edit past days"
                      }
                      onClick={() => setEditingDate(dayStr)}
                      className="px-2.5 py-1.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-[11px] font-heading font-medium text-[var(--text-main)] hover:border-[var(--accent-amber)] hover:text-[var(--accent-amber)] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 shrink-0 transition-colors"
                    >
                      <Edit2 className="w-3 h-3" />
                      Edit
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {editingDate && activeGroupId && (
        <DayEditorModal
          groupId={activeGroupId}
          date={editingDate}
          members={members}
          onClose={() => setEditingDate(null)}
          onSaved={() => void loadData(activeGroupId)}
        />
      )}
    </div>
  );
}
