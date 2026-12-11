"use client";

import { useEffect, useMemo, useState } from "react";
import {
  X,
  Fuel,
  Route,
  Gauge,
  Palmtree,
  RotateCcw,
  Save,
  AlertCircle,
  Clock,
} from "lucide-react";
import { useGroup } from "./GroupProvider";
import {
  fetchAttendanceForDate,
  fetchDailyTotals,
  saveAttendance,
  resetDay,
} from "@/lib/store";
import { calculateDaySplit, calculateFuelExpense } from "@/lib/calculations";
import { formatFullDate } from "@/lib/dateUtils";
import { canResetDay } from "@/lib/authUtils";
import type { DailyTotals, Member } from "@/lib/types";

interface DayEditorModalProps {
  groupId: string;
  date: string;
  members: Member[];
  onClose: () => void;
  onSaved: () => void;
}

export function DayEditorModal({
  groupId,
  date,
  members,
  onClose,
  onSaved,
}: DayEditorModalProps) {
  const { user, profile, activeGroup } = useGroup();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dayTotal, setDayTotal] = useState<DailyTotals | null>(null);
  const [recordedMemberIds, setRecordedMemberIds] = useState<Set<string>>(
    new Set()
  );
  const [attendance, setAttendance] = useState<Record<string, boolean>>({});
  const [distanceStr, setDistanceStr] = useState("");
  const [mileageStr, setMileageStr] = useState("");
  const [priceStr, setPriceStr] = useState("");

  useEffect(() => {
    let active = true;
    async function loadDay() {
      try {
        const [attRows, totalsMap] = await Promise.all([
          fetchAttendanceForDate(groupId, date),
          fetchDailyTotals(groupId, [date]),
        ]);
        if (!active) return;

        const existingTotal = totalsMap[date] ?? null;
        setDayTotal(existingTotal);

        const recIds = new Set(attRows.map((r) => r.member_id));
        setRecordedMemberIds(recIds);

        const editableList = members.filter(
          (m) => m.is_active || recIds.has(m.id)
        );
        const attMap: Record<string, boolean> = {};
        if (attRows.length > 0) {
          for (const row of attRows) {
            attMap[row.member_id] = row.is_present;
          }
        } else {
          const defaultPresent = existingTotal?.is_holiday ? false : true;
          for (const m of editableList) {
            attMap[m.id] = defaultPresent;
          }
        }
        setAttendance(attMap);

        const dVal = Number(
          existingTotal?.distance_km ?? activeGroup?.default_distance_km ?? 0
        );
        const mVal = Number(
          existingTotal?.mileage_kmpl ?? activeGroup?.default_mileage_kmpl ?? 0
        );
        const pVal = Number(
          existingTotal?.petrol_price ?? activeGroup?.default_petrol_price ?? 0
        );

        setDistanceStr(dVal > 0 ? String(dVal) : "");
        setMileageStr(mVal > 0 ? String(mVal) : "");
        setPriceStr(pVal > 0 ? String(pVal) : "");
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load day data."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadDay();
    return () => {
      active = false;
    };
  }, [groupId, date, members, activeGroup]);

  const editableMembers = useMemo(
    () =>
      members
        .filter((m) => m.is_active || recordedMemberIds.has(m.id))
        .map((m) => ({ ...m, is_active: true })),
    [members, recordedMemberIds]
  );

  const distanceNum = parseFloat(distanceStr) || 0;
  const mileageNum = parseFloat(mileageStr) || 0;
  const priceNum = parseFloat(priceStr) || 0;
  const totalFuelCost = calculateFuelExpense(distanceNum, mileageNum, priceNum);

  const split = calculateDaySplit(
    date,
    editableMembers,
    attendance,
    totalFuelCost
  );

  const isHoliday = split.is_holiday;
  const allowReset = canResetDay(activeGroup?.role);

  const handleToggleHoliday = () => {
    const nextPresent = isHoliday;
    const next: Record<string, boolean> = {};
    for (const m of editableMembers) {
      next[m.id] = nextPresent;
    }
    setAttendance(next);
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      await saveAttendance(
        groupId,
        date,
        editableMembers,
        attendance,
        {
          distance_km: distanceNum,
          mileage_kmpl: mileageNum,
          petrol_price: priceNum,
          total_cost: isHoliday ? 0 : totalFuelCost,
        },
        {
          userId: user?.id ?? null,
          userName: profile?.full_name ?? null,
        }
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save day.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setError(null);
    setSaving(true);
    try {
      await resetDay(groupId, date);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reset day.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-editor-title"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-2xl flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-dim)] pb-3">
          <div>
            <span className="text-[10px] font-heading uppercase tracking-widest text-[var(--accent-amber)] block">
              Edit Day Record
            </span>
            <h2
              id="day-editor-title"
              className="text-base font-heading font-bold text-[var(--text-main)]"
            >
              {formatFullDate(date)}
            </h2>
            {dayTotal?.updated_by_name && (
              <p className="text-[11px] text-[var(--text-dim)] flex items-center gap-1 mt-1">
                <Clock className="w-3 h-3 text-[var(--accent-teal)]" />
                Last edited by{" "}
                <span className="text-[var(--text-main)] font-medium">
                  {dayTotal.updated_by_name}
                </span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl border border-[var(--border-dim)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:border-[var(--border-strong)]"
            aria-label="Close editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] text-xs text-[var(--text-main)] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-[var(--accent-red)] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-8 text-center text-xs text-[var(--text-dim)]">
            Loading day details...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] flex flex-col gap-1 focus-within:border-[var(--accent-amber)]">
                <label className="text-[10px] uppercase font-heading text-[var(--text-dim)] flex items-center gap-1">
                  <Route className="w-3 h-3 text-[var(--accent-amber)]" /> Distance
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={distanceStr}
                    onChange={(e) => setDistanceStr(e.target.value)}
                    className="w-full bg-transparent font-num font-bold text-sm text-[var(--text-main)] focus:outline-none"
                  />
                  <span className="text-[11px] text-[var(--text-dim)]">km</span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] flex flex-col gap-1 focus-within:border-[var(--accent-teal)]">
                <label className="text-[10px] uppercase font-heading text-[var(--text-dim)] flex items-center gap-1">
                  <Gauge className="w-3 h-3 text-[var(--accent-teal)]" /> Mileage
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={mileageStr}
                    onChange={(e) => setMileageStr(e.target.value)}
                    className="w-full bg-transparent font-num font-bold text-sm text-[var(--text-main)] focus:outline-none"
                  />
                  <span className="text-[11px] text-[var(--text-dim)]">km/L</span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] flex flex-col gap-1 focus-within:border-[var(--accent-amber)]">
                <label className="text-[10px] uppercase font-heading text-[var(--text-dim)] flex items-center gap-1">
                  <Fuel className="w-3 h-3 text-[var(--accent-amber)]" /> Petrol Price
                </label>
                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-[var(--text-dim)]">₹</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={priceStr}
                    onChange={(e) => setPriceStr(e.target.value)}
                    className="w-full bg-transparent font-num font-bold text-sm text-[var(--text-main)] focus:outline-none"
                  />
                  <span className="text-[11px] text-[var(--text-dim)]">/ L</span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)]/70 flex items-center justify-between gap-2 text-xs">
              <div>
                <span className="text-[var(--text-dim)] font-heading uppercase text-[10px] block">
                  Recalculated Split
                </span>
                <span className="font-num font-bold text-sm text-[var(--text-main)]">
                  ₹{split.total_cost.toFixed(2)} total • ₹{split.cost_per_person.toFixed(2)} / person ({split.present_count} present)
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleHoliday}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-heading font-medium border flex items-center gap-1 transition-colors shrink-0 ${
                  isHoliday
                    ? "border-[var(--accent-amber)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]"
                    : "border-[var(--border-dim)] text-[var(--text-dim)] hover:border-[var(--accent-amber)] hover:text-[var(--accent-amber)]"
                }`}
              >
                <Palmtree className="w-3 h-3" />
                {isHoliday ? "Resume" : "Holiday"}
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-heading uppercase tracking-wider text-[var(--text-dim)]">
                Attendance
              </span>
              {editableMembers.length === 0 ? (
                <p className="text-xs text-[var(--text-dim)]">No members in group.</p>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                  {editableMembers.map((member) => {
                    const isPresent = attendance[member.id] === true;
                    const share = split.attendanceMap[member.id]?.cost_share ?? 0;

                    return (
                      <div
                        key={member.id}
                        className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-heading font-semibold text-[var(--text-main)] truncate">
                            {member.name}
                          </span>
                          {member.is_car_owner && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]">
                              Owner
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="font-num text-xs font-bold text-[var(--text-main)]">
                            ₹{share.toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setAttendance((prev) => ({
                                ...prev,
                                [member.id]: !prev[member.id],
                              }))
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-heading font-bold transition-colors ${
                              isPresent
                                ? "bg-[var(--accent-teal)] text-white"
                                : "bg-[var(--accent-red-soft)] text-[var(--accent-red)] border border-[var(--accent-red)]/40"
                            }`}
                          >
                            {isPresent ? "Present" : "Absent"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {confirmingReset ? (
              <div className="p-3 rounded-xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] flex flex-col gap-2.5">
                <p className="text-xs text-[var(--text-main)]">
                  Reset <strong>{formatFullDate(date)}</strong>? This will delete all attendance and fuel totals for this day.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmingReset(false)}
                    className="px-3 py-1.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-xs font-heading text-[var(--text-main)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleReset}
                    className="px-3 py-1.5 rounded-xl bg-[var(--accent-red)] text-white text-xs font-heading font-semibold"
                  >
                    {saving ? "Resetting..." : "Confirm Reset"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-dim)]">
                {allowReset ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmingReset(true)}
                    className="px-3 py-2 rounded-xl border border-[var(--accent-red)]/40 text-[var(--accent-red)] hover:bg-[var(--accent-red-soft)] text-xs font-heading font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Day
                  </button>
                ) : (
                  <span
                    title="Only group owner or admin can reset a day"
                    className="px-3 py-2 rounded-xl border border-[var(--border-dim)] text-[var(--text-dim)] opacity-50 text-xs font-heading flex items-center gap-1.5 cursor-not-allowed"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Day
                  </span>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-xl border border-[var(--border-dim)] text-xs font-heading text-[var(--text-dim)] hover:text-[var(--text-main)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="px-4 py-2 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-black text-xs font-heading font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
