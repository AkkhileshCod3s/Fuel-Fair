"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { Navigation } from "../components/Navigation";
import { PWAInstaller } from "../components/PWAInstaller";
import { useGroup } from "../components/GroupProvider";
import {
  fetchMembers,
  fetchAttendanceForDate,
  saveAttendance,
  subscribeToRealtimeUpdates,
  fetchDailyTotals,
  getDailyFuelParams,
  saveDailyFuelParams,
} from "../lib/store";
import { Member, DailyTotals } from "../lib/types";
import {
  getTodayInIST,
  formatFullDate,
  isDateLocked,
  getWeekDays,
  getMondayOfWeek,
  formatDayName,
  parseDateString,
  toDateString,
} from "../lib/dateUtils";
import { canEditDay, canManageGroupMembers } from "../lib/authUtils";
import {
  calculateFuelExpense,
  calculateDaySplit,
} from "../lib/calculations";
import {
  Calendar,
  Lock,
  Unlock,
  Car,
  Palmtree,
  Users,
  UserPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Fuel,
  Gauge,
  Route,
  AlertCircle,
} from "lucide-react";

export default function HomePage() {
  const { user, profile, activeGroup, activeGroupId, loading: groupLoading } = useGroup();
  const [todayString] = useState<string>(() => getTodayInIST());
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayInIST());
  const [members, setMembers] = useState<Member[]>([]);
  const [attendance, setAttendance] = useState<Record<string, boolean>>({});
  const [weekTotals, setWeekTotals] = useState<Record<string, DailyTotals>>({});

  const [distanceStr, setDistanceStr] = useState<string>("");
  const [mileageStr, setMileageStr] = useState<string>("");
  const [priceStr, setPriceStr] = useState<string>("");

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [forceUnlocked, setForceUnlocked] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const loadData = useCallback(
    async (
      groupId: string,
      dateToLoad: string,
      defaults?: {
        default_distance_km?: number;
        default_mileage_kmpl?: number;
        default_petrol_price?: number;
      }
    ) => {
      try {
        const monday = getMondayOfWeek(dateToLoad);
        const currentWeekDays = getWeekDays(monday);

        const [membersList, dateAttendance, totalsMap] = await Promise.all([
          fetchMembers(groupId),
          fetchAttendanceForDate(groupId, dateToLoad),
          fetchDailyTotals(groupId, currentWeekDays),
        ]);

        const activeMembers = membersList.filter((m) => m.is_active);
        setMembers(membersList);
        setWeekTotals(totalsMap);

        const attendanceMap: Record<string, boolean> = {};
        if (dateAttendance.length > 0) {
          for (const record of dateAttendance) {
            attendanceMap[record.member_id] = record.is_present;
          }
        } else {
          const dayTotal = totalsMap[dateToLoad];
          const defaultState = dayTotal?.is_holiday ? false : true;
          for (const m of activeMembers) {
            attendanceMap[m.id] = defaultState;
          }
        }
        setAttendance(attendanceMap);

        // Fuel inputs: shared DB record wins; if a day has no saved values yet,
        // prefill from the group's saved defaults.
        const localFuel = getDailyFuelParams(groupId, dateToLoad);
        const dbTotal = totalsMap[dateToLoad];
        const hasSavedDay = Boolean(dbTotal || localFuel);

        const dVal = Number(
          hasSavedDay
            ? dbTotal?.distance_km ?? localFuel?.distance_km ?? 0
            : defaults?.default_distance_km ?? 0
        );
        const mVal = Number(
          hasSavedDay
            ? dbTotal?.mileage_kmpl ?? localFuel?.mileage_kmpl ?? 0
            : defaults?.default_mileage_kmpl ?? 0
        );
        const pVal = Number(
          hasSavedDay
            ? dbTotal?.petrol_price ?? localFuel?.petrol_price ?? 0
            : defaults?.default_petrol_price ?? 0
        );
        setDistanceStr(dVal > 0 ? String(dVal) : "");
        setMileageStr(mVal > 0 ? String(mVal) : "");
        setPriceStr(pVal > 0 ? String(pVal) : "");
      } catch {
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!activeGroupId) return;
    const timer = setTimeout(() => {
      setLoading(true);
      setForceUnlocked(false);
      setError(null);
      void loadData(activeGroupId, selectedDate, activeGroup ?? undefined);
    }, 0);
    return () => clearTimeout(timer);
  }, [
    activeGroupId,
    selectedDate,
    activeGroup?.default_distance_km,
    activeGroup?.default_mileage_kmpl,
    activeGroup?.default_petrol_price,
    activeGroup,
    loadData,
  ]);

  useEffect(() => {
    if (!activeGroupId) return;
    const unsubscribe = subscribeToRealtimeUpdates(activeGroupId, () => {
      fetchMembers(activeGroupId).then((list) => setMembers(list));
      fetchAttendanceForDate(activeGroupId, selectedDate).then((records) => {
        if (records.length > 0) {
          const map: Record<string, boolean> = {};
          for (const r of records) map[r.member_id] = r.is_present;
          setAttendance(map);
        }
      });
      const monday = getMondayOfWeek(selectedDate);
      fetchDailyTotals(activeGroupId, getWeekDays(monday)).then((t) => setWeekTotals(t));
    });

    return () => {
      unsubscribe();
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [activeGroupId, selectedDate]);

  const activeMembers = members.filter((m) => m.is_active);
  const role = activeGroup?.role;
  const isAdmin = canManageGroupMembers(role);
  const roleCanEditSelected = canEditDay(role, selectedDate, todayString);
  const isSelectedToday = selectedDate === todayString;
  const isSelectedPast = isDateLocked(selectedDate, todayString);
  const isSelectedFuture = selectedDate > todayString;
  const isLocked = !roleCanEditSelected || (isSelectedPast && !forceUnlocked);
  const lockTooltip = !roleCanEditSelected
    ? "Only group owner or admin can edit days other than today (IST)"
    : isLocked
    ? "Unlock this past record to edit"
    : undefined;

  const distanceNum = parseFloat(distanceStr) || 0;
  const mileageNum = parseFloat(mileageStr) || 0;
  const priceNum = parseFloat(priceStr) || 0;

  const totalCalculatedFuelCost = calculateFuelExpense(distanceNum, mileageNum, priceNum);
  const currentSplit = calculateDaySplit(
    selectedDate,
    activeMembers,
    attendance,
    totalCalculatedFuelCost
  );
  const presentCount = currentSplit.present_count;
  const isHoliday = currentSplit.is_holiday;
  const costPerPerson = activeMembers.length === 0 ? 0 : currentSplit.cost_per_person;
  const litresNeeded = mileageNum > 0 ? (distanceNum / mileageNum).toFixed(2) : "0.00";

  const auditMeta = {
    userId: user?.id ?? null,
    userName: profile?.full_name ?? null,
  };

  const handleToggleMember = async (memberId: string) => {
    if (isLocked || !activeGroupId) return;
    const nextAttendance = {
      ...attendance,
      [memberId]: !attendance[memberId],
    };
    setAttendance(nextAttendance);
    setError(null);

    setSaving(true);
    try {
      await saveAttendance(
        activeGroupId,
        selectedDate,
        activeMembers,
        nextAttendance,
        {
          distance_km: distanceNum,
          mileage_kmpl: mileageNum,
          petrol_price: priceNum,
          total_cost: totalCalculatedFuelCost,
        },
        auditMeta
      );
      const totals = await fetchDailyTotals(activeGroupId, [selectedDate]);
      setWeekTotals((prev) => ({ ...prev, ...totals }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save attendance.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleHoliday = async () => {
    if (isLocked || !activeGroupId) return;
    const willBeHoliday = !isHoliday;
    const nextAttendance: Record<string, boolean> = {};
    for (const m of activeMembers) {
      nextAttendance[m.id] = !willBeHoliday;
    }
    setAttendance(nextAttendance);
    setError(null);

    setSaving(true);
    try {
      await saveAttendance(
        activeGroupId,
        selectedDate,
        activeMembers,
        nextAttendance,
        {
          distance_km: distanceNum,
          mileage_kmpl: mileageNum,
          petrol_price: priceNum,
          total_cost: willBeHoliday ? 0 : totalCalculatedFuelCost,
        },
        auditMeta
      );
      const totals = await fetchDailyTotals(activeGroupId, [selectedDate]);
      setWeekTotals((prev) => ({ ...prev, ...totals }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update holiday status.");
    } finally {
      setSaving(false);
    }
  };

  const handleMarkAll = async (present: boolean) => {
    if (isLocked || !activeGroupId) return;
    const nextAttendance: Record<string, boolean> = {};
    for (const m of activeMembers) {
      nextAttendance[m.id] = present;
    }
    setAttendance(nextAttendance);
    setError(null);

    setSaving(true);
    try {
      await saveAttendance(
        activeGroupId,
        selectedDate,
        activeMembers,
        nextAttendance,
        {
          distance_km: distanceNum,
          mileage_kmpl: mileageNum,
          petrol_price: priceNum,
          total_cost: present ? totalCalculatedFuelCost : 0,
        },
        auditMeta
      );
      const totals = await fetchDailyTotals(activeGroupId, [selectedDate]);
      setWeekTotals((prev) => ({ ...prev, ...totals }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update attendance.");
    } finally {
      setSaving(false);
    }
  };

  const handleFuelInputChange = (
    field: "distance" | "mileage" | "price",
    valueStr: string
  ) => {
    if (isLocked || !activeGroupId) return;

    const newDist = field === "distance" ? valueStr : distanceStr;
    const newMile = field === "mileage" ? valueStr : mileageStr;
    const newPrice = field === "price" ? valueStr : priceStr;

    if (field === "distance") setDistanceStr(valueStr);
    if (field === "mileage") setMileageStr(valueStr);
    if (field === "price") setPriceStr(valueStr);

    const d = parseFloat(newDist) || 0;
    const m = parseFloat(newMile) || 0;
    const p = parseFloat(newPrice) || 0;

    saveDailyFuelParams(activeGroupId, selectedDate, {
      distance_km: d,
      mileage_kmpl: m,
      petrol_price: p,
    });

    const total = calculateFuelExpense(d, m, p);
    setWeekTotals((prev) => ({
      ...prev,
      [selectedDate]: {
        date: selectedDate,
        total_cost: isHoliday ? 0 : total,
        present_count: presentCount,
        is_holiday: isHoliday,
        distance_km: d,
        mileage_kmpl: m,
        petrol_price: p,
        updated_by: user?.id ?? null,
        updated_by_name: profile?.full_name ?? prev[selectedDate]?.updated_by_name ?? null,
      },
    }));

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    const groupIdSnapshot = activeGroupId;
    const metaSnapshot = { ...auditMeta };
    saveTimeoutRef.current = setTimeout(async () => {
      setSaving(true);
      try {
        await saveAttendance(
          groupIdSnapshot,
          selectedDate,
          activeMembers,
          attendance,
          {
            distance_km: d,
            mileage_kmpl: m,
            petrol_price: p,
            total_cost: isHoliday ? 0 : total,
          },
          metaSnapshot
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save fuel inputs.");
      } finally {
        setSaving(false);
      }
    }, 400);
  };

  const monday = getMondayOfWeek(selectedDate);
  const weekDays = getWeekDays(monday);

  // Persist any debounced fuel-input edit right away, e.g. before switching
  // days/weeks or when the tab is closed, so no entry is ever lost.
  const flushPendingSave = async () => {
    if (!saveTimeoutRef.current || !activeGroupId || isLocked) return;
    clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = null;
    try {
      await saveAttendance(
        activeGroupId,
        selectedDate,
        activeMembers,
        attendance,
        {
          distance_km: distanceNum,
          mileage_kmpl: mileageNum,
          petrol_price: priceNum,
          total_cost: isHoliday ? 0 : totalCalculatedFuelCost,
        },
        auditMeta
      );
    } catch {}
  };

  const flushRef = useRef(flushPendingSave);
  useEffect(() => {
    flushRef.current = flushPendingSave;
  });

  useEffect(() => {
    const onPageHide = () => {
      void flushRef.current();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") void flushRef.current();
    };
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const changeWeek = (offsetWeeks: number) => {
    void flushPendingSave();
    const currentMon = parseDateString(monday);
    currentMon.setDate(currentMon.getDate() + offsetWeeks * 7);
    setSelectedDate(toDateString(currentMon));
  };

  const handleSelectDate = (dateStr: string) => {
    void flushPendingSave();
    setSelectedDate(dateStr);
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent">
      <Navigation />
      <PWAInstaller />

      <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-4 py-5 pb-mobile-nav">
        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] text-xs text-[var(--text-main)] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-[var(--accent-red)] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 flex flex-col gap-5">
            <div className="flex flex-col gap-2.5 p-3.5 sm:p-4 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] shadow-md">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => changeWeek(-1)}
                    className="p-1.5 rounded-xl border border-[var(--border-dim)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition-colors"
                    aria-label="Previous week"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-[var(--accent-amber)]" />
                    <span className="text-xs font-heading font-semibold text-[var(--text-main)]">
                      {formatFullDate(selectedDate)}
                    </span>
                    {selectedDate === todayString && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-heading font-bold uppercase bg-[var(--accent-amber)] text-black">
                        Today
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => changeWeek(1)}
                    className="p-1.5 rounded-xl border border-[var(--border-dim)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition-colors"
                    aria-label="Next week"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {!isLocked && activeMembers.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleHoliday}
                    className={`px-2.5 py-1 rounded-xl text-xs font-heading font-medium border transition-colors flex items-center gap-1.5 ${
                      isHoliday
                        ? "border-[var(--accent-amber)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] hover:bg-[var(--accent-amber)] hover:text-black"
                        : "border-[var(--border-dim)] bg-[var(--bg-surface-elevated)]/60 text-[var(--text-dim)] hover:border-[var(--accent-amber)] hover:text-[var(--accent-amber)]"
                    }`}
                  >
                    <Palmtree className="w-3.5 h-3.5" />
                    {isHoliday ? "Holiday Marked (Resume Travel)" : "Mark as Holiday"}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-1.5 pt-1 border-t border-[var(--border-dim)]">
                {weekDays.map((dayStr) => {
                  const isSelected = dayStr === selectedDate;
                  const isToday = dayStr === todayString;
                  const isPast = isDateLocked(dayStr, todayString);
                  const dayTotal = weekTotals[dayStr];
                  const dayIsHoliday = dayTotal?.is_holiday;

                  return (
                    <button
                      key={dayStr}
                      type="button"
                      onClick={() => handleSelectDate(dayStr)}
                      className={`flex flex-col items-center py-2 px-1 rounded-xl border text-center transition-all ${
                        isSelected
                          ? "border-[var(--accent-amber)] bg-[var(--bg-app)] shadow-sm text-[var(--text-main)] font-semibold"
                          : "border-[var(--border-dim)] bg-[var(--bg-surface-elevated)]/60 text-[var(--text-dim)] hover:border-[var(--border-strong)] hover:text-[var(--text-main)]"
                      }`}
                    >
                      <span className="text-[10px] font-heading uppercase tracking-wide truncate w-full">
                        {formatDayName(dayStr, "short")}
                      </span>
                      <span className="text-xs font-num font-bold mt-0.5">
                        {dayStr.split("-")[2]}
                      </span>
                      <div className="flex items-center gap-0.5 mt-1 min-h-[10px]">
                        {isToday && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-amber)]" />
                        )}
                        {dayIsHoliday && (
                          <Palmtree className="w-2.5 h-2.5 text-[var(--accent-amber)]" />
                        )}
                        {isPast && !dayIsHoliday && (
                          <Lock className="w-2.5 h-2.5 text-[var(--text-dim)] opacity-60" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] p-4 flex flex-col gap-3 shadow-md">
              <div className="flex items-center justify-between border-b border-[var(--border-dim)] pb-2.5">
                <div className="flex items-center gap-2">
                  <Fuel className="w-4 h-4 text-[var(--accent-amber)]" />
                  <span className="text-xs font-heading font-semibold uppercase tracking-wider text-[var(--text-main)]">
                    Trip & Fuel Inputs
                  </span>
                </div>
                <span className="text-[11px] font-num text-[var(--text-dim)]">
                  (Distance ÷ Mileage) × Rate
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] flex flex-col gap-1 focus-within:border-[var(--accent-amber)] transition-colors">
                  <label className="text-[10px] uppercase font-heading text-[var(--text-dim)] flex items-center gap-1">
                    <Route className="w-3 h-3 text-[var(--accent-amber)]" /> Distance Travelled
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      disabled={isLocked}
                      title={lockTooltip}
                      placeholder="0"
                      value={distanceStr}
                      onChange={(e) => handleFuelInputChange("distance", e.target.value)}
                      className="w-full bg-transparent font-num font-bold text-base text-[var(--text-main)] placeholder:text-[var(--text-dim)]/40 focus:outline-none disabled:opacity-60"
                    />
                    <span className="text-xs font-heading text-[var(--text-dim)] shrink-0">km</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] flex flex-col gap-1 focus-within:border-[var(--accent-teal)] transition-colors">
                  <label className="text-[10px] uppercase font-heading text-[var(--text-dim)] flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-[var(--accent-teal)]" /> Vehicle Mileage
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      disabled={isLocked}
                      title={lockTooltip}
                      placeholder="0"
                      value={mileageStr}
                      onChange={(e) => handleFuelInputChange("mileage", e.target.value)}
                      className="w-full bg-transparent font-num font-bold text-base text-[var(--text-main)] placeholder:text-[var(--text-dim)]/40 focus:outline-none disabled:opacity-60"
                    />
                    <span className="text-xs font-heading text-[var(--text-dim)] shrink-0">km/L</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] flex flex-col gap-1 focus-within:border-[var(--accent-amber)] transition-colors">
                  <label className="text-[10px] uppercase font-heading text-[var(--text-dim)] flex items-center gap-1">
                    <Fuel className="w-3 h-3 text-[var(--accent-amber)]" /> Petrol Price
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-heading text-[var(--text-dim)] shrink-0">₹</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      disabled={isLocked}
                      title={lockTooltip}
                      placeholder="0"
                      value={priceStr}
                      onChange={(e) => handleFuelInputChange("price", e.target.value)}
                      className="w-full bg-transparent font-num font-bold text-base text-[var(--text-main)] placeholder:text-[var(--text-dim)]/40 focus:outline-none disabled:opacity-60"
                    />
                    <span className="text-xs font-heading text-[var(--text-dim)] shrink-0">/ L</span>
                  </div>
                </div>
              </div>

              <div className="p-2 rounded-xl bg-[var(--bg-surface-elevated)]/40 border border-[var(--border-dim)] flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] font-num text-[var(--text-dim)]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span>{distanceNum} km ÷ {mileageNum} km/L</span>
                  <span>= <strong className="text-[var(--text-main)]">{litresNeeded} L fuel</strong></span>
                </div>
                <div className="flex items-center gap-1">
                  <span>{litresNeeded} L × ₹{priceNum}/L =</span>
                  <strong className="text-[var(--accent-amber)] font-bold text-xs">
                    ₹{totalCalculatedFuelCost.toFixed(2)} Total
                  </strong>
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 flex flex-col gap-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-[var(--border-dim)] pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-heading uppercase tracking-widest text-[var(--accent-amber)]">
                    Daily Split Readout
                  </span>
                  {activeMembers.length === 0 ? (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-heading font-semibold bg-[var(--border-dim)] text-[var(--text-dim)]">
                      Awaiting Members
                    </span>
                  ) : isHoliday ? (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-heading font-semibold bg-[var(--border-dim)] text-[var(--text-dim)] flex items-center gap-1">
                      <Palmtree className="w-3 h-3 text-[var(--accent-amber)]" /> Holiday / Off Day
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-heading font-semibold bg-[var(--accent-teal-soft)] text-[var(--accent-teal)] flex items-center gap-1 border border-[var(--accent-teal)]/20">
                      <Car className="w-3 h-3" /> In Transit
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-[var(--text-dim)] font-num">
                  {!roleCanEditSelected ? (
                    <button
                      type="button"
                      disabled
                      title="Only group owner or admin can edit days other than today (IST)"
                      className="flex items-center gap-1 text-[11px] font-heading font-medium text-[var(--text-dim)] opacity-60 cursor-not-allowed"
                    >
                      <Lock className="w-3 h-3" />{" "}
                      {isSelectedFuture ? "Future Date (Admin only)" : "Past Record (Admin only)"}
                    </button>
                  ) : isLocked ? (
                    <button
                      type="button"
                      onClick={() => setForceUnlocked(true)}
                      className="flex items-center gap-1 text-[11px] font-heading font-medium text-[var(--text-dim)] hover:text-[var(--accent-amber)] transition-colors"
                    >
                      <Lock className="w-3 h-3" /> Past Record (Unlock)
                    </button>
                  ) : forceUnlocked ? (
                    <button
                      type="button"
                      onClick={() => setForceUnlocked(false)}
                      className="flex items-center gap-1 text-[11px] font-heading font-medium text-[var(--accent-amber)]"
                    >
                      <Unlock className="w-3 h-3" /> Editing Past Record
                    </button>
                  ) : isAdmin && !isSelectedToday ? (
                    <span className="flex items-center gap-1 text-[11px] font-heading text-[var(--accent-amber)]">
                      <Unlock className="w-3 h-3" /> Admin Edit Mode
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[11px] font-heading text-[var(--accent-teal)]">
                      <Clock className="w-3 h-3" /> Active Today
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <div>
                  <p className="text-xs font-heading tracking-wide uppercase text-[var(--text-dim)] mb-1">
                    Cost Per Present Member
                  </p>
                  <div className="flex items-baseline gap-1 font-num text-[var(--text-main)]">
                    <span className="text-2xl font-normal text-[var(--text-dim)]">₹</span>
                    <span className="text-5xl sm:text-6xl font-extrabold tracking-tight">
                      {costPerPerson.toFixed(2)}
                    </span>
                    <span className="text-sm text-[var(--text-dim)] font-medium ml-1">
                      / person
                    </span>
                  </div>
                </div>

                <div className="flex sm:flex-col justify-between sm:items-end gap-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-dim)]">
                  <div className="text-left sm:text-right">
                    <span className="text-[11px] text-[var(--text-dim)] uppercase font-heading">Day Fuel Total</span>
                    <p className="font-num text-lg font-bold text-[var(--text-main)]">
                      ₹{activeMembers.length === 0 || isHoliday ? "0.00" : totalCalculatedFuelCost.toFixed(2)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-[var(--text-dim)] uppercase font-heading">Present</span>
                    <p className="font-num text-sm font-semibold text-[var(--accent-teal)]">
                      {presentCount} of {activeMembers.length} {activeMembers.length === 1 ? "member" : "members"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--border-dim)] flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-[var(--text-dim)] flex flex-col gap-0.5">
                  <span>
                    {activeMembers.length === 0 && "No members in carpool yet. Share your invite code on Members."}
                    {activeMembers.length > 0 && isHoliday && "Day marked as Holiday / Off. Fuel cost = ₹0 for everyone."}
                    {activeMembers.length > 0 && !isHoliday && presentCount === 0 && "Zero present members. Cost = ₹0 (nil) for everyone."}
                    {activeMembers.length > 0 && !isHoliday && presentCount === 1 && `Only 1 member present. Absorbs full ₹${totalCalculatedFuelCost.toFixed(2)} alone.`}
                    {activeMembers.length > 0 && !isHoliday && presentCount > 1 && `₹${totalCalculatedFuelCost.toFixed(2)} split equally among ${presentCount} present members.`}
                  </span>
                  {weekTotals[selectedDate]?.updated_by_name && (
                    <span className="text-[10px] text-[var(--text-dim)]">
                      Last edited by <strong className="text-[var(--text-main)]">{weekTotals[selectedDate].updated_by_name}</strong>
                    </span>
                  )}
                </div>

                {!isLocked && activeMembers.length > 0 && (
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => handleMarkAll(true)}
                      className="px-2.5 py-1 text-xs font-heading font-medium rounded-xl border border-[var(--border-dim)] hover:border-[var(--accent-teal)] hover:text-[var(--accent-teal)] transition-colors"
                    >
                      All Present
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkAll(false)}
                      className="px-2.5 py-1 text-xs font-heading font-medium rounded-xl border border-[var(--border-dim)] hover:border-[var(--accent-red)] hover:text-[var(--accent-red)] transition-colors"
                    >
                      All Absent
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-3 lg:sticky lg:top-20">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--text-dim)] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[var(--accent-amber)]" />
                Member Attendance ({formatDayName(selectedDate, "short")})
              </h2>
              {saving && (
                <span className="text-[11px] font-heading text-[var(--accent-amber)] animate-pulse">
                  Saving...
                </span>
              )}
            </div>

            {loading || groupLoading || !activeGroupId ? (
              <div className="p-8 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-dim)]">
                Loading members and attendance...
              </div>
            ) : activeMembers.length === 0 ? (
              <div className="p-8 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-3 shadow-md">
                <div className="w-12 h-12 rounded-full border border-[var(--border-strong)] bg-[var(--bg-app)] flex items-center justify-center text-[var(--accent-amber)]">
                  <Users className="w-6 h-6" />
                </div>
                <div className="max-w-xs">
                  <h3 className="font-heading font-semibold text-sm text-[var(--text-main)]">
                    No carpool members added yet
                  </h3>
                  <p className="text-xs text-[var(--text-dim)] mt-1">
                    Add yourself and your carpool group members to start calculating the daily fuel split.
                  </p>
                </div>
                <Link
                  href="/members"
                  className="px-4 py-2 rounded-xl text-xs font-heading font-semibold bg-[var(--accent-amber)] text-black hover:bg-[var(--accent-amber-hover)] transition-colors flex items-center gap-1.5 mt-1"
                >
                  <UserPlus className="w-4 h-4" />
                  Add Members
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {activeMembers.map((member) => {
                  const isPresent = attendance[member.id] === true;
                  const share = isHoliday ? 0 : isPresent ? costPerPerson : 0;

                  return (
                    <div
                      key={member.id}
                      className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all shadow-sm ${
                        isPresent
                          ? "border-[var(--accent-teal)]/40 bg-[var(--bg-surface)]"
                          : "border-[var(--border-dim)] bg-[var(--bg-surface)]/60 opacity-80"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-heading font-bold text-sm shrink-0 border ${
                            isPresent
                              ? "bg-[var(--accent-teal-soft)] border-[var(--accent-teal)] text-[var(--accent-teal)]"
                              : "bg-[var(--accent-red-soft)] border-[var(--accent-red)] text-[var(--accent-red)]"
                          }`}
                        >
                          {member.name.charAt(0).toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-heading font-semibold text-sm text-[var(--text-main)] truncate">
                              {member.name}
                            </p>
                            {member.is_car_owner && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-heading font-bold uppercase bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border border-[var(--accent-amber)]/30">
                                Owner
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--text-dim)] flex items-center gap-1 mt-0.5">
                            {isPresent ? (
                              <span className="text-[var(--accent-teal)] font-medium">Present in car</span>
                            ) : (
                              <span className="text-[var(--accent-red)] font-medium">Absent</span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <span className="text-[10px] uppercase font-heading text-[var(--text-dim)]">
                            Share
                          </span>
                          <p className="font-num text-sm sm:text-base font-bold text-[var(--text-main)]">
                            ₹{share.toFixed(2)}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={isLocked}
                          title={lockTooltip}
                          onClick={() => handleToggleMember(member.id)}
                          aria-label={`Toggle attendance for ${member.name}`}
                          className={`w-14 h-8 rounded-full p-1 transition-colors duration-200 ease-in-out focus:outline-none border ${
                            isLocked ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                          } ${
                            isPresent
                              ? "bg-[var(--accent-teal)] border-[var(--accent-teal)]"
                              : "bg-[var(--accent-red)] border-[var(--accent-red)]"
                          }`}
                        >
                          <div
                            className={`w-6 h-6 rounded-full bg-white flex items-center justify-center text-[10px] font-bold shadow-sm transition-transform duration-200 ease-in-out ${
                              isPresent ? "translate-x-6 text-[var(--accent-teal)]" : "translate-x-0 text-[var(--accent-red)]"
                            }`}
                          >
                            {isPresent ? "IN" : "OUT"}
                          </div>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
