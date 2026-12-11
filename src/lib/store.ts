import { supabase, isSupabaseConfigured } from "./supabase";
import { Member, DailyAttendance, DailyTotals } from "./types";
import { calculateDaySplit, DEFAULT_FUEL_COST } from "./calculations";
import { getGroupStorageKey } from "./authUtils";

const INITIAL_MEMBERS: Member[] = [];

const LOCAL_STORAGE_MEMBERS_BASE = "fuelfair_members_v3";
const LOCAL_STORAGE_ATTENDANCE_BASE = "fuelfair_attendance_v3";
const LOCAL_STORAGE_TOTALS_BASE = "fuelfair_totals_v3";
const LOCAL_STORAGE_FUEL_PARAMS_BASE = "fuelfair_fuel_params_v2";
const LOCAL_STORAGE_DAILY_FUEL_BASE = "fuelfair_daily_fuel_v2";
const LOCAL_STORAGE_WEEK_PAID_BASE = "fuelfair_week_paid_v2";

export function getDailyFuelParams(
  groupId: string,
  date: string
): {
  distance_km: number;
  mileage_kmpl: number;
  petrol_price: number;
} | null {
  if (typeof window === "undefined" || !groupId) return null;
  try {
    const raw = localStorage.getItem(
      getGroupStorageKey(LOCAL_STORAGE_DAILY_FUEL_BASE, groupId)
    );
    if (!raw) return null;
    const map = JSON.parse(raw);
    return map[date] || null;
  } catch {
    return null;
  }
}

export function saveDailyFuelParams(
  groupId: string,
  date: string,
  params: {
    distance_km: number;
    mileage_kmpl: number;
    petrol_price: number;
  }
): void {
  if (typeof window === "undefined" || !groupId) return;
  try {
    const key = getGroupStorageKey(LOCAL_STORAGE_DAILY_FUEL_BASE, groupId);
    const raw = localStorage.getItem(key);
    const map = raw ? JSON.parse(raw) : {};
    map[date] = params;
    localStorage.setItem(key, JSON.stringify(map));
  } catch {}
}

export function getWeekPaidStatus(
  groupId: string,
  weekStart: string
): Record<string, boolean> {
  if (typeof window === "undefined" || !groupId) return {};
  try {
    const raw = localStorage.getItem(
      getGroupStorageKey(LOCAL_STORAGE_WEEK_PAID_BASE, groupId)
    );
    if (!raw) return {};
    const map = JSON.parse(raw);
    return map[weekStart] || {};
  } catch {
    return {};
  }
}

export async function fetchWeekPaidStatus(
  groupId: string,
  weekStart: string
): Promise<Record<string, boolean>> {
  const local = getWeekPaidStatus(groupId, weekStart);
  if (isSupabaseConfigured() && supabase && groupId) {
    try {
      const { data, error } = await supabase
        .from("weekly_payments")
        .select("*")
        .eq("group_id", groupId)
        .eq("week_start", weekStart);
      if (!error && data && data.length > 0) {
        const merged = { ...local };
        for (const row of data) {
          merged[row.member_id] = row.is_paid;
        }
        if (typeof window !== "undefined") {
          const key = getGroupStorageKey(LOCAL_STORAGE_WEEK_PAID_BASE, groupId);
          const raw = localStorage.getItem(key);
          const map = raw ? JSON.parse(raw) : {};
          map[weekStart] = merged;
          localStorage.setItem(key, JSON.stringify(map));
        }
        return merged;
      }
    } catch {}
  }
  return local;
}

export function setWeekMemberPaid(
  groupId: string,
  weekStart: string,
  memberId: string,
  paid: boolean,
  memberName?: string
): void {
  if (typeof window === "undefined" || !groupId) return;
  try {
    const key = getGroupStorageKey(LOCAL_STORAGE_WEEK_PAID_BASE, groupId);
    const raw = localStorage.getItem(key);
    const map = raw ? JSON.parse(raw) : {};
    if (!map[weekStart]) map[weekStart] = {};
    map[weekStart][memberId] = paid;
    if (memberName) {
      map[weekStart][memberName.trim().toLowerCase()] = paid;
    }
    localStorage.setItem(key, JSON.stringify(map));
    broadcastLocalUpdate(groupId);
  } catch {}

  if (isSupabaseConfigured() && supabase) {
    supabase
      .from("weekly_payments")
      .upsert(
        {
          group_id: groupId,
          week_start: weekStart,
          member_id: memberId,
          is_paid: paid,
        },
        { onConflict: "group_id,week_start,member_id" }
      )
      .then(() => {}, () => {});
  }
}

export function getSavedFuelParams(groupId: string): {
  distance_km: number;
  mileage_kmpl: number;
  petrol_price: number;
} {
  // Defaults are zero: an unentered value must never masquerade as 40/16/100.
  const ZEROS = { distance_km: 0, mileage_kmpl: 0, petrol_price: 0 };
  if (typeof window === "undefined" || !groupId) return ZEROS;
  const raw = localStorage.getItem(
    getGroupStorageKey(LOCAL_STORAGE_FUEL_PARAMS_BASE, groupId)
  );
  if (!raw) return ZEROS;
  try {
    return JSON.parse(raw);
  } catch {
    return ZEROS;
  }
}

export function saveDefaultFuelParams(
  groupId: string,
  params: {
    distance_km: number;
    mileage_kmpl: number;
    petrol_price: number;
  }
): void {
  if (typeof window !== "undefined" && groupId) {
    localStorage.setItem(
      getGroupStorageKey(LOCAL_STORAGE_FUEL_PARAMS_BASE, groupId),
      JSON.stringify(params)
    );
  }
}

function getLocalMembers(groupId: string): Member[] {
  if (typeof window === "undefined" || !groupId) return INITIAL_MEMBERS;
  const key = getGroupStorageKey(LOCAL_STORAGE_MEMBERS_BASE, groupId);
  const raw = localStorage.getItem(key);
  if (!raw) {
    localStorage.setItem(key, JSON.stringify(INITIAL_MEMBERS));
    return INITIAL_MEMBERS;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return INITIAL_MEMBERS;
  }
}

function setLocalMembers(groupId: string, members: Member[]): void {
  if (typeof window === "undefined" || !groupId) return;
  try {
    localStorage.setItem(
      getGroupStorageKey(LOCAL_STORAGE_MEMBERS_BASE, groupId),
      JSON.stringify(members)
    );
  } catch {}
}

function getLocalAttendance(groupId: string): DailyAttendance[] {
  if (typeof window === "undefined" || !groupId) return [];
  const raw = localStorage.getItem(
    getGroupStorageKey(LOCAL_STORAGE_ATTENDANCE_BASE, groupId)
  );
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function setLocalAttendance(groupId: string, attendance: DailyAttendance[]): void {
  if (typeof window === "undefined" || !groupId) return;
  try {
    localStorage.setItem(
      getGroupStorageKey(LOCAL_STORAGE_ATTENDANCE_BASE, groupId),
      JSON.stringify(attendance)
    );
  } catch {}
}

function getLocalTotals(groupId: string): Record<string, DailyTotals> {
  if (typeof window === "undefined" || !groupId) return {};
  const raw = localStorage.getItem(
    getGroupStorageKey(LOCAL_STORAGE_TOTALS_BASE, groupId)
  );
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function setLocalTotals(
  groupId: string,
  totals: Record<string, DailyTotals>
): void {
  if (typeof window === "undefined" || !groupId) return;
  try {
    localStorage.setItem(
      getGroupStorageKey(LOCAL_STORAGE_TOTALS_BASE, groupId),
      JSON.stringify(totals)
    );
  } catch {}
}

function broadcastLocalUpdate(groupId?: string) {
  if (typeof window !== "undefined") {
    try {
      const channel = new BroadcastChannel("fuelfair_sync");
      channel.postMessage({ type: "SYNC", groupId });
      channel.close();
    } catch {}
    window.dispatchEvent(
      new CustomEvent("fuelfair_local_update", { detail: { groupId } })
    );
  }
}

export async function fetchMembers(groupId: string): Promise<Member[]> {
  if (!groupId) return [];
  if (isSupabaseConfigured() && supabase) {
    try {
      const { data, error } = await supabase
        .from("members")
        .select("*")
        .eq("group_id", groupId)
        .order("created_at", { ascending: true });
      if (!error && data) {
        const list = data as Member[];
        const userIds = Array.from(
          new Set(
            list
              .map((m) => m.user_id)
              .filter((id): id is string => Boolean(id))
          )
        );

        if (userIds.length > 0) {
          try {
            const { data: profilesData, error: profilesError } = await supabase
              .from("profiles")
              .select("id, full_name")
              .in("id", userIds);
            if (!profilesError && profilesData) {
              const nameById = new Map<string, string | null>(
                profilesData.map((p: { id: string; full_name: string | null }) => [
                  p.id,
                  p.full_name,
                ])
              );
              for (const member of list) {
                if (member.user_id) {
                  member.linked_account_name = nameById.get(member.user_id) ?? null;
                }
              }
            }
          } catch {}
        }

        setLocalMembers(groupId, list);
        return list;
      }
    } catch {}
  }
  return getLocalMembers(groupId);
}

export async function fetchAttendanceForDate(
  groupId: string,
  date: string
): Promise<DailyAttendance[]> {
  if (!groupId) return [];
  if (isSupabaseConfigured() && supabase) {
    try {
      const { data, error } = await supabase
        .from("daily_attendance")
        .select("*")
        .eq("group_id", groupId)
        .eq("date", date);
      if (!error && data) {
        const rows = data as DailyAttendance[];
        const merged = getLocalAttendance(groupId).filter((a) => a.date !== date);
        merged.push(...rows);
        setLocalAttendance(groupId, merged);
        return rows;
      }
    } catch {}
  }
  const all = getLocalAttendance(groupId);
  return all.filter((a) => a.date === date);
}

export async function fetchAttendanceForRange(
  groupId: string,
  startDate: string,
  endDate: string
): Promise<DailyAttendance[]> {
  if (!groupId) return [];
  if (isSupabaseConfigured() && supabase) {
    try {
      const { data, error } = await supabase
        .from("daily_attendance")
        .select("*")
        .eq("group_id", groupId)
        .gte("date", startDate)
        .lte("date", endDate);
      if (!error && data) {
        const rows = data as DailyAttendance[];
        const outside = getLocalAttendance(groupId).filter(
          (a) => a.date < startDate || a.date > endDate
        );
        setLocalAttendance(groupId, [...outside, ...rows]);
        return rows;
      }
    } catch {}
  }
  const all = getLocalAttendance(groupId);
  return all.filter((a) => a.date >= startDate && a.date <= endDate);
}

export async function fetchDailyTotals(
  groupId: string,
  dates?: string[]
): Promise<Record<string, DailyTotals>> {
  if (!groupId) return {};
  let map: Record<string, DailyTotals> = {};

  if (isSupabaseConfigured() && supabase) {
    try {
      let query = supabase
        .from("daily_totals")
        .select("*")
        .eq("group_id", groupId);
      if (dates && dates.length > 0) {
        query = query.in("date", dates);
      }
      const { data, error } = await query;
      if (!error && data) {
        const cached = getLocalTotals(groupId);
        for (const item of data) {
          const total = item as DailyTotals;
          map[total.date] = total;
          cached[total.date] = total;
        }
        setLocalTotals(groupId, cached);
        return map;
      }
    } catch {}
  }

  const local = getLocalTotals(groupId);
  if (dates && dates.length > 0) {
    for (const d of dates) {
      if (local[d]) map[d] = local[d];
    }
  } else {
    map = { ...local };
  }

  // NOTE: Shared values in Supabase are the single source of truth for all devices.
  // Do not overlay device-local fuel params on top of them.
  return map;
}

export async function saveAttendance(
  groupId: string,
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
  if (!groupId) return;
  const customCost =
    fuelParams?.total_cost !== undefined ? fuelParams.total_cost : DEFAULT_FUEL_COST;
  const split = calculateDaySplit(date, members, attendanceState, customCost);

  if (fuelParams) {
    saveDailyFuelParams(groupId, date, {
      distance_km: fuelParams.distance_km,
      mileage_kmpl: fuelParams.mileage_kmpl,
      petrol_price: fuelParams.petrol_price,
    });
  }

  // Always update per-group localStorage cache so offline fallback stays current.
  const existingAttendance = getLocalAttendance(groupId).filter(
    (a) => a.date !== date
  );
  for (const [memberId, info] of Object.entries(split.attendanceMap)) {
    existingAttendance.push({
      id: `att-${groupId}-${date}-${memberId}`,
      group_id: groupId,
      date,
      member_id: memberId,
      is_present: info.is_present,
      cost_share: info.cost_share,
    });
  }
  setLocalAttendance(groupId, existingAttendance);

  const totals = getLocalTotals(groupId);
  totals[date] = {
    group_id: groupId,
    date,
    total_cost: split.total_cost,
    present_count: split.present_count,
    is_holiday: split.is_holiday,
    distance_km: fuelParams?.distance_km ?? 0,
    mileage_kmpl: fuelParams?.mileage_kmpl ?? 0,
    petrol_price: fuelParams?.petrol_price ?? 0,
  };
  setLocalTotals(groupId, totals);

  if (isSupabaseConfigured() && supabase) {
    try {
      const rows = Object.entries(split.attendanceMap).map(([memberId, info]) => ({
        group_id: groupId,
        date,
        member_id: memberId,
        is_present: info.is_present,
        cost_share: info.cost_share,
      }));

      const { error: attendanceError } = await supabase
        .from("daily_attendance")
        .upsert(rows, {
          onConflict: "group_id,date,member_id",
        });
      if (attendanceError) {
        console.error("Failed to sync attendance:", attendanceError.message);
      }

      // Persist fuel inputs too, so every device loads the same values.
      const { error: totalsError } = await supabase.from("daily_totals").upsert(
        {
          group_id: groupId,
          date,
          total_cost: split.total_cost,
          present_count: split.present_count,
          is_holiday: split.is_holiday,
          distance_km: fuelParams?.distance_km ?? 0,
          mileage_kmpl: fuelParams?.mileage_kmpl ?? 0,
          petrol_price: fuelParams?.petrol_price ?? 0,
        },
        {
          onConflict: "group_id,date",
        }
      );
      if (totalsError) {
        console.error("Failed to sync day totals:", totalsError.message);
      }
      return;
    } catch {}
  }

  broadcastLocalUpdate(groupId);
}

export async function addMember(
  groupId: string,
  name: string,
  isCarOwner: boolean = false,
  userId: string | null = null
): Promise<Member> {
  const currentMembers = await fetchMembers(groupId);
  const effectiveIsOwner = isCarOwner || currentMembers.length === 0;

  const newMember: Member = {
    id:
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `mem-${Date.now()}`,
    group_id: groupId,
    user_id: userId,
    name,
    is_car_owner: effectiveIsOwner,
    is_active: true,
  };

  if (isSupabaseConfigured() && supabase && groupId) {
    if (effectiveIsOwner) {
      await supabase
        .from("members")
        .update({ is_car_owner: false })
        .eq("group_id", groupId);
    }
    const { data, error } = await supabase
      .from("members")
      .insert([newMember])
      .select()
      .single();
    if (error) {
      throw new Error(error.message);
    }
    if (data) {
      const created = data as Member;
      const cached = getLocalMembers(groupId);
      if (effectiveIsOwner) {
        cached.forEach((m) => {
          m.is_car_owner = false;
        });
      }
      cached.push(created);
      setLocalMembers(groupId, cached);
      return created;
    }
  }

  const members = getLocalMembers(groupId);
  if (effectiveIsOwner) {
    members.forEach((m) => {
      m.is_car_owner = false;
    });
  }
  members.push(newMember);
  setLocalMembers(groupId, members);
  broadcastLocalUpdate(groupId);
  return newMember;
}

export async function updateMember(
  groupId: string,
  id: string,
  updates: Partial<Member>
): Promise<void> {
  if (!groupId) return;

  if (isSupabaseConfigured() && supabase) {
    if (updates.is_car_owner) {
      await supabase
        .from("members")
        .update({ is_car_owner: false })
        .eq("group_id", groupId)
        .neq("id", id);
    }
    const { error } = await supabase
      .from("members")
      .update(updates)
      .eq("group_id", groupId)
      .eq("id", id);
    if (error) {
      throw new Error(error.message);
    }
  }

  const members = getLocalMembers(groupId);
  const index = members.findIndex((m) => m.id === id);
  if (index !== -1) {
    if (updates.is_car_owner) {
      members.forEach((m) => {
        m.is_car_owner = false;
      });
    }
    members[index] = { ...members[index], ...updates };
    setLocalMembers(groupId, members);
    if (!isSupabaseConfigured()) {
      broadcastLocalUpdate(groupId);
    }
  }
}

export async function setMemberActiveStatus(
  groupId: string,
  id: string,
  isActive: boolean
): Promise<void> {
  await updateMember(groupId, id, { is_active: isActive });
}

function subscribeToLocalUpdates(
  groupId: string,
  callback: () => void
): () => void {
  const handleLocal = () => callback();
  let bc: BroadcastChannel | null = null;
  try {
    bc = new BroadcastChannel("fuelfair_sync");
    bc.onmessage = (event) => {
      if (!event.data?.groupId || event.data.groupId === groupId) {
        callback();
      }
    };
  } catch {}

  window.addEventListener("fuelfair_local_update", handleLocal);
  window.addEventListener("storage", handleLocal);

  return () => {
    window.removeEventListener("fuelfair_local_update", handleLocal);
    window.removeEventListener("storage", handleLocal);
    if (bc) bc.close();
  };
}

export function subscribeToGroupMembers(
  groupId: string,
  callback: () => void
): () => void {
  if (!groupId) return () => {};

  const client = supabase;
  if (isSupabaseConfigured() && client) {
    const channel = client
      .channel(`fuelfair_members_sync_${groupId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "members",
          filter: `group_id=eq.${groupId}`,
        },
        () => callback()
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }

  return subscribeToLocalUpdates(groupId, callback);
}

export function subscribeToRealtimeUpdates(
  groupId: string,
  callback: () => void
): () => void {
  if (!groupId) return () => {};

  const client = supabase;
  if (isSupabaseConfigured() && client) {
    const channel = client
      .channel(`fuelfair_realtime_sync_${groupId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "members",
          filter: `group_id=eq.${groupId}`,
        },
        () => callback()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "daily_attendance",
          filter: `group_id=eq.${groupId}`,
        },
        () => callback()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "daily_totals",
          filter: `group_id=eq.${groupId}`,
        },
        () => callback()
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }

  return subscribeToLocalUpdates(groupId, callback);
}
