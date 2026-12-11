"use client";

import { useEffect, useState, useCallback } from "react";
import { Navigation } from "../../components/Navigation";
import { useGroup } from "../../components/GroupProvider";
import {
  fetchMembers,
  fetchAttendanceForRange,
  fetchDailyTotals,
  subscribeToRealtimeUpdates,
  fetchWeekPaidStatus,
} from "../../lib/store";
import {
  getTodayDateString,
  getMondayOfWeek,
  getWeekDays,
  formatWeekLabel,
  parseDateString,
  toDateString,
} from "../../lib/dateUtils";
import { aggregateWeekAttendance, AggregatedWeekResult } from "../../lib/calculations";
import {
  History as HistoryIcon,
  ChevronDown,
  ChevronUp,
  Check,
  Fuel,
  Calendar,
} from "lucide-react";

interface PastWeekItem {
  summary: AggregatedWeekResult;
  paidStatus: Record<string, boolean>;
}

export default function HistoryPage() {
  const { activeGroupId, loading: groupLoading } = useGroup();
  const currentMonday = getMondayOfWeek(getTodayDateString());
  const [pastWeeks, setPastWeeks] = useState<PastWeekItem[]>([]);
  const [expandedWeeks, setExpandedWeeks] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState<boolean>(true);

  const loadData = useCallback(async (groupId: string) => {
    try {
      const pastMondays: string[] = [];
      for (let i = 1; i <= 12; i++) {
        const d = parseDateString(currentMonday);
        d.setDate(d.getDate() - i * 7);
        pastMondays.push(toDateString(d));
      }

      const earliest = pastMondays[pastMondays.length - 1];
      const latestDays = getWeekDays(pastMondays[0]);
      const latest = latestDays[latestDays.length - 1];

      const [membersList, allAttendances, allTotals] = await Promise.all([
        fetchMembers(groupId),
        fetchAttendanceForRange(groupId, earliest, latest),
        fetchDailyTotals(groupId),
      ]);

      const candidateMondays: string[] = [];
      const items: PastWeekItem[] = [];
      for (const mon of pastMondays) {
        const agg = aggregateWeekAttendance(mon, membersList, allAttendances, allTotals);
        const hasAttendance = allAttendances.some((a) => agg.days.includes(a.date));
        const hasTotals = agg.days.some((d) => allTotals[d]);

        if (hasAttendance || hasTotals || agg.grandTotal > 0) {
          candidateMondays.push(mon);
          items.push({
            summary: agg,
            paidStatus: {},
          });
        }
      }

      const paidResults = await Promise.all(
        candidateMondays.map((mon) => fetchWeekPaidStatus(groupId, mon))
      );
      items.forEach((item, idx) => {
        item.paidStatus = paidResults[idx] ?? {};
      });

      setPastWeeks(items);
    } catch {
    } finally {
      setLoading(false);
    }
  }, [currentMonday]);

  useEffect(() => {
    if (!activeGroupId) return;
    const timer = setTimeout(() => {
      setLoading(true);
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

  const toggleWeek = (weekStart: string) => {
    setExpandedWeeks((prev) => ({
      ...prev,
      [weekStart]: !prev[weekStart],
    }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent">
      <Navigation />

      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-6 pb-28 md:pb-12 flex flex-col gap-4">
        <div className="p-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] flex items-center justify-center text-[var(--accent-amber)] shrink-0">
              <HistoryIcon className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-heading uppercase tracking-widest text-[var(--accent-amber)] block">
                Archives
              </span>
              <h1 className="text-base font-heading font-bold text-[var(--text-main)]">
                Past Weeks History
              </h1>
            </div>
          </div>

          <span className="text-xs font-heading font-medium px-2.5 py-1 rounded-full border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-dim)]">
            {pastWeeks.length} {pastWeeks.length === 1 ? "Week" : "Weeks"}
          </span>
        </div>

        {loading || groupLoading || !activeGroupId ? (
          <div className="p-8 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-dim)]">
            Loading archived weeks...
          </div>
        ) : pastWeeks.length === 0 ? (
          <div className="p-8 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-2.5 shadow-md">
            <div className="w-10 h-10 rounded-full border border-[var(--border-dim)] bg-[var(--bg-app)] flex items-center justify-center text-[var(--text-dim)]">
              <Calendar className="w-5 h-5" />
            </div>
            <h3 className="font-heading font-semibold text-sm text-[var(--text-main)]">
              No Completed Past Weeks
            </h3>
            <p className="text-xs text-[var(--text-dim)] max-w-xs">
              Completed weeks automatically archive here once the week rolls over after Sunday midnight.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {pastWeeks.map(({ summary, paidStatus }) => {
              const isExpanded = !!expandedWeeks[summary.weekStart];

              return (
                <div
                  key={summary.weekStart}
                  className="rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] overflow-hidden transition-all shadow-md hover:border-[var(--border-strong)]"
                >
                  <button
                    type="button"
                    onClick={() => toggleWeek(summary.weekStart)}
                    className="w-full p-4 flex items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-surface-elevated)]/30"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Calendar className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />
                      <span className="font-heading font-semibold text-sm text-[var(--text-main)] truncate">
                        {formatWeekLabel(summary.weekStart, summary.weekEnd)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-num text-sm font-bold text-[var(--accent-amber)]">
                        ₹{summary.grandTotal.toFixed(2)}
                      </span>
                      <div className="w-6 h-6 rounded-lg border border-[var(--border-dim)] bg-[var(--bg-app)] flex items-center justify-center text-[var(--text-dim)]">
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </div>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-[var(--border-dim)] p-4 bg-[var(--bg-app)]/40 flex flex-col gap-3">
                      <div className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-surface)]">
                        <div className="flex items-center gap-2">
                          <Fuel className="w-4 h-4 text-[var(--accent-amber)]" />
                          <span className="text-xs font-heading uppercase text-[var(--text-dim)]">
                            TOTAL WEEK FUEL SPENT
                          </span>
                        </div>
                        <span className="font-num font-extrabold text-base text-[var(--text-main)]">
                          ₹{summary.grandTotal.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex flex-col gap-2">
                        {summary.members.length === 0 ? (
                          <p className="text-xs text-[var(--text-dim)] text-center py-2">
                            No member attendance recorded for this week.
                          </p>
                        ) : (
                          summary.members.map((member) => {
                            const isPaid = !!(
                              paidStatus[member.memberId] ||
                              paidStatus[member.memberName.trim().toLowerCase()]
                            );

                            return (
                              <div
                                key={member.memberId}
                                className="p-3 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-surface)] flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-7 h-7 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] flex items-center justify-center font-heading font-bold text-xs shrink-0 text-[var(--text-main)]">
                                    {member.memberName.charAt(0).toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-heading font-semibold text-sm text-[var(--text-main)] truncate">
                                        {member.memberName}
                                      </span>
                                      {member.isCarOwner && (
                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border border-[var(--accent-amber)]/20">
                                          Owner
                                        </span>
                                      )}
                                    </div>
                                    <span className="font-num text-xs font-bold text-[var(--accent-amber)]">
                                      ₹{member.totalOwed.toFixed(2)}
                                    </span>
                                  </div>
                                </div>

                                <div>
                                  {isPaid ? (
                                    <span className="px-2.5 py-1 rounded-xl text-xs font-heading font-semibold bg-[var(--accent-teal-soft)] text-[var(--accent-teal)] border border-[var(--accent-teal)]/30 flex items-center gap-1">
                                      <Check className="w-3 h-3 stroke-[3]" />
                                      Paid
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-1 rounded-xl text-xs font-heading font-medium bg-[var(--bg-app)] text-[var(--text-dim)] border border-[var(--border-dim)]">
                                      Not Paid
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
