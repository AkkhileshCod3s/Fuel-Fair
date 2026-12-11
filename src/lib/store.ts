import { supabase, isSupabaseConfigured } from "./supabase";
import { Member, DailyAttendance, DailyTotals } from "./types";
import { calculateDaySplit, DEFAULT_FUEL_COST } from "./calculations";

const INITIAL_MEMBERS: Member[] = [];

const LOCAL_STORAGE_MEMBERS_KEY = "fuelfair_members_v2";
const LOCAL_STORAGE_ATTENDANCE_KEY = "fuelfair_attendance_v2";
const LOCAL_STORAGE_TOTALS_KEY = "fuelfair_totals_v2";
const LOCAL_STORAGE_FUEL_PARAMS_KEY = "fuelfair_fuel_params";
const LOCAL_STORAGE_DAILY_FUEL_KEY = "fuelfair_daily_fuel_v1";
const LOCAL_STORAGE_WEEK_PAID_KEY = "fuelfair_week_paid_v1";

export function getDailyFuelParams(date: string): {
  distance_km: number;
  mileage_kmpl: number;
  petrol_price: number;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_DAILY_FUEL_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    return map[date] || null;
  } catch {
    return null;
  }
}

export function saveDailyFuelParams(
  date: string,
  params: {
    distance_km: number;
    mileage_kmpl: number;
    petrol_price: number;
  }
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_DAILY_FUEL_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[date] = params;
    localStorage.setItem(LOCAL_STORAGE_DAILY_FUEL_KEY, JSON.stringify(map));
  } catch {}
}

export function getWeekPaidStatus(weekStart: string): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_WEEK_PAID_KEY);
    if (!raw) return {};
    const map = JSON.parse(raw);
    return map[weekStart] || {};
  } catch {
    return {};
  }
}

export async function fetchWeekPaidStatus(weekStart: string): Promise<Record<string, boolean>> {
  const local = getWeekPaidStatus(weekStart);
  if (isSupabaseConfigured() && supabase) {
    try {
      const { data, error } = await supabase
        .from("weekly_payments")
        .select("*")
        .eq("week_start", weekStart);
      if (!error && data && data.length > 0) {
        const merged = { ...local };
        for (const row of data) {
          merged[row.member_id] = row.is_paid;
        }
        if (typeof window !== "undefined") {
          const raw = localStorage.getItem(LOCAL_STORAGE_WEEK_PAID_KEY);
          const map = raw ? JSON.parse(raw) : {};
          map[weekStart] = merged;
          localStorage.setItem(LOCAL_STORAGE_WEEK_PAID_KEY, JSON.stringify(map));
        }
        return merged;
      }
    } catch {}
  }
  return local;
}

export function setWeekMemberPaid(weekStart: string, memberId: string, paid: boolean, memberName?: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_WEEK_PAID_KEY);
    const map = raw ? JSON.parse(raw) : {};
    if (!map[weekStart]) map[weekStart] = {};
    map[weekStart][memberId] = paid;
    if (memberName) {
      map[weekStart][memberName.trim().toLowerCase()] = paid;
    }
    localStorage.setItem(LOCAL_STORAGE_WEEK_PAID_KEY, JSON.stringify(map));
    broadcastLocalUpdate();
  } catch {}

  if (isSupabaseConfigured() && supabase) {
    supabase
      .from("weekly_payments")
      .upsert({
        week_start: weekStart,
        member_id: memberId,
        is_paid: paid,
      })
      .then(() => {}, () => {});
  }
}

export function getSavedFuelParams(): {
  distance_km: number;
  mileage_kmpl: number;
  petrol_price: number;
} {
  // Defaults are zero: an unentered value must never masquerade as 40/16/100.
  const ZEROS = { distance_km: 0, mileage_kmpl: 0, petrol_price: 0 };
  if (typeof window === "undefined") return ZEROS;
  const raw = localStorage.getItem(LOCAL_STORAGE_FUEL_PARAMS_KEY);
  if (!raw) return ZEROS;
  try {
    return JSON.parse(raw);
  } catch {
    return ZEROS;
  }
}

export function saveDefaultFuelParams(params: {
  distance_km: number;
  mileage_kmpl: number;
  petrol_price: number;
}): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(LOCAL_STORAGE_FUEL_PARAMS_KEY, JSON.stringify(params));
  }
}

function getLocalMembers(): Member[] {
  if (typeof window === "undefined") return INITIAL_MEMBERS;
  const raw = localStorage.getItem(LOCAL_STORAGE_MEMBERS_KEY);
  if (!raw) {
    localStorage.setItem(LOCAL_STORAGE_MEMBERS_KEY, JSON.stringify(INITIAL_MEMBERS));
    return INITIAL_MEMBERS;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return INITIAL_MEMBERS;
  }
}

function getLocalAttendance(): DailyAttendance[] {
  if (typeof window === "undefined") return [];
  const raw = localStorage.getItem(LOCAL_STORAGE_ATTENDANCE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function getLocalTotals(): Record<string, DailyTotals> {
  if (typeof window === "undefined") return {};
  const raw = localStorage.getItem(LOCAL_STORAGE_TOTALS_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function broadcastLocalUpdate() {
  if (typeof window !== "undefined") {
    try {
      const channel = new BroadcastChannel("fuelfair_sync");
      channel.postMessage({ type: "SYNC" });
      channel.close();
    } catch {}
    window.dispatchEvent(new Event("fuelfair_local_update"));
  }
}

export async function fetchMembers(): Promise<Member[]> {
  if (isSupabaseConfigured() && supabase) {
    const { data, error } = await supabase
      .from("members")
      .select("*")
      .order("created_at", { ascending: true });
    if (!error && data) {
      return data as Member[];
    }
  }
  return getLocalMembers();
}

export async function fetchAttendanceForDate(date: string): Promise<DailyAttendance[]> {
  if (isSupabaseConfigured() && supabase) {
    const { data, error } = await supabase
      .from("daily_attendance")
      .select("*")
      .eq("date", date);
    if (!error && data) {
      return data as DailyAttendance[];
    }
  }
  const all = getLocalAttendance();
  return all.filter((a) => a.date === date);
}

export async function fetchAttendanceForRange(
  startDate: string,
  endDate: string
): Promise<DailyAttendance[]> {
  if (isSupabaseConfigured() && supabase) {
    const { data, error } = await supabase
      .from("daily_attendance")
      .select("*")
      .gte("date", startDate)
      .lte("date", endDate);
    if (!error && data) {
      return data as DailyAttendance[];
    }
  }
  const all = getLocalAttendance();
  return all.filter((a) => a.date >= startDate && a.date <= endDate);
}

export async function fetchDailyTotals(dates?: string[]): Promise<Record<string, DailyTotals>> {
  let map: Record<string, DailyTotals> = {};
  if (isSupabaseConfigured() && supabase) {
    let query = supabase.from("daily_totals").select("*");
    if (dates && dates.length > 0) {
      query = query.in("date", dates);
    }
    const { data, error } = await query;
    if (!error && data) {
      for (const item of data) {
        map[item.date] = item as DailyTotals;
      }
    }
  } else {
    const local = getLocalTotals();
    if (dates && dates.length > 0) {
      for (const d of dates) {
        if (local[d]) map[d] = local[d];
      }
    } else {
      map = { ...local };
    }
  }

  // NOTE: Shared values in Supabase are the single source of truth for all devices.
  // Do not overlay device-local fuel params on top of them.
  return map;
}

export async function saveAttendance(
  date: string,
  members: Member[],
  attendanceState: Record<string, boolean>,
  fuelParams?: {
    distance_km: number;
    mileage_kmpl: number;
    petrol_price: number;
    total_cost?: number;
  }
): Promise<void> {
  const customCost =
    fuelParams?.total_cost !== undefined ? fuelParams.total_cost : DEFAULT_FUEL_COST;
  const split = calculateDaySplit(date, members, attendanceState, customCost);

  if (fuelParams) {
    saveDailyFuelParams(date, {
      distance_km: fuelParams.distance_km,
      mileage_kmpl: fuelParams.mileage_kmpl,
      petrol_price: fuelParams.petrol_price,
    });
  }

  if (isSupabaseConfigured() && supabase) {
    const rows = Object.entries(split.attendanceMap).map(([memberId, info]) => ({
      date,
      member_id: memberId,
      is_present: info.is_present,
      cost_share: info.cost_share,
    }));

    const { error: attendanceError } = await supabase
      .from("daily_attendance")
      .upsert(rows, {
        onConflict: "date,member_id",
      });
    if (attendanceError) console.error("Failed to sync attendance:", attendanceError.message);

    // Persist fuel inputs too, so every device loads the same values.
    const { error: totalsError } = await supabase.from("daily_totals").upsert({
      date,
      total_cost: split.total_cost,
      present_count: split.present_count,
      is_holiday: split.is_holiday,
      distance_km: fuelParams?.distance_km ?? 0,
      mileage_kmpl: fuelParams?.mileage_kmpl ?? 0,
      petrol_price: fuelParams?.petrol_price ?? 0,
    });
    if (totalsError) console.error("Failed to sync day totals:", totalsError.message);
    return;
  }

  const existingAttendance = getLocalAttendance().filter((a) => a.date !== date);
  for (const [memberId, info] of Object.entries(split.attendanceMap)) {
    existingAttendance.push({
      id: `att-${date}-${memberId}`,
      date,
      member_id: memberId,
      is_present: info.is_present,
      cost_share: info.cost_share,
    });
  }
  localStorage.setItem(LOCAL_STORAGE_ATTENDANCE_KEY, JSON.stringify(existingAttendance));

  const totals = getLocalTotals();
  totals[date] = {
    date,
    total_cost: split.total_cost,
    present_count: split.present_count,
    is_holiday: split.is_holiday,
    distance_km: fuelParams?.distance_km ?? 0,
    mileage_kmpl: fuelParams?.mileage_kmpl ?? 0,
    petrol_price: fuelParams?.petrol_price ?? 0,
  };
  localStorage.setItem(LOCAL_STORAGE_TOTALS_KEY, JSON.stringify(totals));
  broadcastLocalUpdate();
}

export async function addMember(name: string, isCarOwner: boolean = false): Promise<Member> {
  const currentMembers = await fetchMembers();
  const effectiveIsOwner = isCarOwner || currentMembers.length === 0;

  const newMember: Member = {
    id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `mem-${Date.now()}`,
    name,
    is_car_owner: effectiveIsOwner,
    is_active: true,
  };

  if (isSupabaseConfigured() && supabase) {
    if (effectiveIsOwner) {
      await supabase.from("members").update({ is_car_owner: false }).neq("id", "placeholder");
    }
    const { data, error } = await supabase.from("members").insert([newMember]).select().single();
    if (!error && data) {
      return data as Member;
    }
  }

  const members = getLocalMembers();
  if (effectiveIsOwner) {
    members.forEach((m) => {
      m.is_car_owner = false;
    });
  }
  members.push(newMember);
  localStorage.setItem(LOCAL_STORAGE_MEMBERS_KEY, JSON.stringify(members));
  broadcastLocalUpdate();
  return newMember;
}

export async function updateMember(id: string, updates: Partial<Member>): Promise<void> {
  if (isSupabaseConfigured() && supabase) {
    if (updates.is_car_owner) {
      await supabase.from("members").update({ is_car_owner: false }).neq("id", id);
    }
    await supabase.from("members").update(updates).eq("id", id);
    return;
  }

  const members = getLocalMembers();
  const index = members.findIndex((m) => m.id === id);
  if (index !== -1) {
    if (updates.is_car_owner) {
      members.forEach((m) => {
        m.is_car_owner = false;
      });
    }
    members[index] = { ...members[index], ...updates };
    localStorage.setItem(LOCAL_STORAGE_MEMBERS_KEY, JSON.stringify(members));
    broadcastLocalUpdate();
  }
}

export async function setMemberActiveStatus(id: string, isActive: boolean): Promise<void> {
  await updateMember(id, { is_active: isActive });
}

export function subscribeToRealtimeUpdates(callback: () => void): () => void {
  const client = supabase;
  if (isSupabaseConfigured() && client) {
    const channel = client
      .channel("fuelfair_realtime_sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "members" },
        () => callback()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "daily_attendance" },
        () => callback()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "daily_totals" },
        () => callback()
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }

  const handleLocal = () => callback();
  let bc: BroadcastChannel | null = null;
  try {
    bc = new BroadcastChannel("fuelfair_sync");
    bc.onmessage = () => callback();
  } catch {}

  window.addEventListener("fuelfair_local_update", handleLocal);
  window.addEventListener("storage", handleLocal);

  return () => {
    window.removeEventListener("fuelfair_local_update", handleLocal);
    window.removeEventListener("storage", handleLocal);
    if (bc) bc.close();
  };
}
