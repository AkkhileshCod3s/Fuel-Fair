import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "./supabase";
import {
  Member,
  DailyAttendance,
  DailyTotals,
  Payment,
  PaymentStatus,
  GroupMemberEntry,
  GroupRole,
} from "./types";
import { calculateDaySplit, DEFAULT_FUEL_COST } from "./calculations";
import { getGroupStorageKey } from "./authUtils";

const INITIAL_MEMBERS: Member[] = [];

const LOCAL_STORAGE_MEMBERS_BASE = "fuelfair_members_v3";
const LOCAL_STORAGE_ATTENDANCE_BASE = "fuelfair_attendance_v3";
const LOCAL_STORAGE_TOTALS_BASE = "fuelfair_totals_v3";
const LOCAL_STORAGE_FUEL_PARAMS_BASE = "fuelfair_fuel_params_v2";
const LOCAL_STORAGE_DAILY_FUEL_BASE = "fuelfair_daily_fuel_v2";
const LOCAL_STORAGE_WEEK_PAID_BASE = "fuelfair_week_paid_v2";
const LOCAL_STORAGE_PAYMENTS_BASE = "fuelfair_payments_v1";

function isPermissionOrValidationError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code) return true;
  const msg = (error.message || "").toLowerCase();
  return (
    msg.includes("row-level security") ||
    msg.includes("permission") ||
    msg.includes("violates") ||
    msg.includes("not allowed") ||
    msg.includes("authentication")
  );
}

async function resolveProfileMap(
  client: SupabaseClient,
  userIds: (string | null | undefined)[]
): Promise<Map<string, { full_name: string | null; avatar_url: string | null }>> {
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => Boolean(id)))
  );
  const map = new Map<string, { full_name: string | null; avatar_url: string | null }>();
  if (uniqueIds.length === 0) return map;

  try {
    const { data, error } = await client
      .from("profiles")
      .select("id, full_name, avatar_url")
      .in("id", uniqueIds);
    if (!error && data) {
      for (const p of data as {
        id: string;
        full_name: string | null;
        avatar_url: string | null;
      }[]) {
        map.set(p.id, { full_name: p.full_name, avatar_url: p.avatar_url });
      }
    }
  } catch {}
  return map;
}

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

function removeDailyFuelParams(groupId: string, date: string): void {
  if (typeof window === "undefined" || !groupId) return;
  try {
    const key = getGroupStorageKey(LOCAL_STORAGE_DAILY_FUEL_BASE, groupId);
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const map = JSON.parse(raw);
    delete map[date];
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

function getLocalPayments(groupId: string): Payment[] {
  if (typeof window === "undefined" || !groupId) return [];
  const raw = localStorage.getItem(
    getGroupStorageKey(LOCAL_STORAGE_PAYMENTS_BASE, groupId)
  );
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function setLocalPayments(groupId: string, payments: Payment[]): void {
  if (typeof window === "undefined" || !groupId) return;
  try {
    localStorage.setItem(
      getGroupStorageKey(LOCAL_STORAGE_PAYMENTS_BASE, groupId),
      JSON.stringify(payments)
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
        const profileMap = await resolveProfileMap(
          supabase,
          list.map((m) => m.user_id)
        );
        for (const member of list) {
          if (member.user_id) {
            member.linked_account_name =
              profileMap.get(member.user_id)?.full_name ?? null;
          }
        }
        setLocalMembers(groupId, list);
        return list;
      }
    } catch {}
  }
  return getLocalMembers(groupId);
}

export async function fetchGroupMembers(
  groupId: string
): Promise<GroupMemberEntry[]> {
  if (!groupId) return [];
  if (isSupabaseConfigured() && supabase) {
    try {
      const { data, error } = await supabase
        .from("group_members")
        .select("group_id, user_id, role, joined_at")
        .eq("group_id", groupId)
        .order("joined_at", { ascending: true });
      if (!error && data) {
        const rows = data as GroupMemberEntry[];
        const profileMap = await resolveProfileMap(
          supabase,
          rows.map((r) => r.user_id)
        );
        return rows.map((r) => ({
          ...r,
          role: r.role as GroupRole,
          full_name: profileMap.get(r.user_id)?.full_name ?? null,
          avatar_url: profileMap.get(r.user_id)?.avatar_url ?? null,
        }));
      }
    } catch {}
  }
  return [];
}

export async function setGroupMemberRole(
  groupId: string,
  userId: string,
  role: "admin" | "member"
): Promise<void> {
  if (!groupId || !userId) return;
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error("Role management requires a Supabase connection.");
  }
  const { error } = await supabase.rpc("set_member_role", {
    group_id: groupId,
    user_id: userId,
    role,
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function removeGroupMember(
  groupId: string,
  userId: string
): Promise<void> {
  if (!groupId || !userId) return;
  if (isSupabaseConfigured() && supabase) {
    const { error } = await supabase.rpc("remove_group_member", {
      group_id: groupId,
      user_id: userId,
    });
    if (error) {
      throw new Error(error.message);
    }
  }
  const members = getLocalMembers(groupId).map((m) =>
    m.user_id === userId ? { ...m, is_active: false } : m
  );
  setLocalMembers(groupId, members);
  broadcastLocalUpdate(groupId);
}

export async function leaveGroupRpc(groupId: string): Promise<void> {
  if (!groupId) return;
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error("Cannot leave the local fallback group.");
  }
  const { error } = await supabase.rpc("leave_group", {
    group_id: groupId,
  });
  if (error) {
    throw new Error(error.message);
  }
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
        const profileMap = await resolveProfileMap(
          supabase,
          rows.map((r) => r.updated_by)
        );
        for (const r of rows) {
          if (r.updated_by) {
            r.updated_by_name = profileMap.get(r.updated_by)?.full_name ?? null;
          }
        }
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

export async function fetchAllAttendance(
  groupId: string
): Promise<DailyAttendance[]> {
  if (!groupId) return [];
  if (isSupabaseConfigured() && supabase) {
    try {
      const { data, error } = await supabase
        .from("daily_attendance")
        .select("*")
        .eq("group_id", groupId);
      if (!error && data) {
        const rows = data as DailyAttendance[];
        setLocalAttendance(groupId, rows);
        return rows;
      }
    } catch {}
  }
  return getLocalAttendance(groupId);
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
        const rows = data as DailyTotals[];
        const profileMap = await resolveProfileMap(
          supabase,
          rows.map((item) => item.updated_by)
        );
        const cached = getLocalTotals(groupId);
        for (const total of rows) {
          if (total.updated_by) {
            total.updated_by_name =
              profileMap.get(total.updated_by)?.full_name ?? null;
          }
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
  },
  auditMeta?: {
    userId?: string | null;
    userName?: string | null;
  }
): Promise<void> {
  if (!groupId) return;
  const customCost =
    fuelParams?.total_cost !== undefined ? fuelParams.total_cost : DEFAULT_FUEL_COST;
  const split = calculateDaySplit(date, members, attendanceState, customCost);
  const nowIso = new Date().toISOString();
  const updatedBy = auditMeta?.userId ?? null;
  const updatedByName = auditMeta?.userName ?? null;

  if (isSupabaseConfigured() && supabase) {
    try {
      const rows = Object.entries(split.attendanceMap).map(([memberId, info]) => ({
        group_id: groupId,
        date,
        member_id: memberId,
        is_present: info.is_present,
        cost_share: info.cost_share,
        updated_by: updatedBy,
        updated_at: nowIso,
      }));

      if (rows.length > 0) {
        const { error: attendanceError } = await supabase
          .from("daily_attendance")
          .upsert(rows, {
            onConflict: "group_id,date,member_id",
          });
        if (attendanceError) {
          if (isPermissionOrValidationError(attendanceError)) {
            throw new Error(attendanceError.message);
          }
          console.error("Failed to sync attendance:", attendanceError.message);
        }
      }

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
          updated_by: updatedBy,
          updated_at: nowIso,
        },
        {
          onConflict: "group_id,date",
        }
      );
      if (totalsError) {
        if (isPermissionOrValidationError(totalsError)) {
          throw new Error(totalsError.message);
        }
        console.error("Failed to sync day totals:", totalsError.message);
      }
    } catch (err) {
      if (err instanceof Error && isPermissionOrValidationError({ message: err.message })) {
        throw err;
      }
      // Network/offline error: fall through to local cache update below
    }
  }

  if (fuelParams) {
    saveDailyFuelParams(groupId, date, {
      distance_km: fuelParams.distance_km,
      mileage_kmpl: fuelParams.mileage_kmpl,
      petrol_price: fuelParams.petrol_price,
    });
  }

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
      updated_by: updatedBy,
      updated_at: nowIso,
      updated_by_name: updatedByName,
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
    updated_by: updatedBy,
    updated_at: nowIso,
    updated_by_name: updatedByName,
  };
  setLocalTotals(groupId, totals);

  if (!isSupabaseConfigured()) {
    broadcastLocalUpdate(groupId);
  }
}

export async function resetDay(groupId: string, date: string): Promise<void> {
  if (!groupId || !date) return;

  if (isSupabaseConfigured() && supabase) {
    const { error: attError } = await supabase
      .from("daily_attendance")
      .delete()
      .eq("group_id", groupId)
      .eq("date", date);
    if (attError) {
      throw new Error(attError.message);
    }

    const { error: totalsError } = await supabase
      .from("daily_totals")
      .delete()
      .eq("group_id", groupId)
      .eq("date", date);
    if (totalsError) {
      throw new Error(totalsError.message);
    }
  }

  const remainingAtt = getLocalAttendance(groupId).filter(
    (a) => a.date !== date
  );
  setLocalAttendance(groupId, remainingAtt);

  const totals = getLocalTotals(groupId);
  delete totals[date];
  setLocalTotals(groupId, totals);
  removeDailyFuelParams(groupId, date);

  broadcastLocalUpdate(groupId);
}

export async function fetchPayments(groupId: string): Promise<Payment[]> {
  if (!groupId) return [];
  if (isSupabaseConfigured() && supabase) {
    try {
      const { data, error } = await supabase
        .from("payments")
        .select("*")
        .eq("group_id", groupId)
        .order("paid_on", { ascending: false })
        .order("created_at", { ascending: false });
      if (!error && data) {
        const list = (data as Payment[]).map((p) => ({
          ...p,
          amount: Number(p.amount),
        }));
        setLocalPayments(groupId, list);
        return list;
      }
    } catch {}
  }
  return getLocalPayments(groupId);
}

export async function createPayment(
  groupId: string,
  input: {
    from_member_id: string;
    to_member_id: string;
    amount: number;
    note?: string;
    paid_on: string;
    status: PaymentStatus;
    created_by?: string | null;
  }
): Promise<Payment> {
  if (!groupId) throw new Error("Group is required.");
  if (!input.amount || input.amount <= 0) {
    throw new Error("Payment amount must be greater than 0.");
  }

  const trimmedNote = input.note?.trim() || null;

  if (isSupabaseConfigured() && supabase) {
    const payload = {
      group_id: groupId,
      from_member_id: input.from_member_id,
      to_member_id: input.to_member_id,
      amount: Number(input.amount.toFixed(2)),
      note: trimmedNote,
      paid_on: input.paid_on,
      status: input.status,
      created_by: input.created_by ?? null,
      confirmed_by:
        input.status === "confirmed" ? input.created_by ?? null : null,
    };

    const { data, error } = await supabase
      .from("payments")
      .insert([payload])
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }

    const created: Payment = {
      ...(data as Payment),
      amount: Number((data as Payment).amount),
    };
    const cached = getLocalPayments(groupId);
    setLocalPayments(groupId, [created, ...cached]);
    return created;
  }

  const created: Payment = {
    id:
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `pay-${Date.now()}`,
    group_id: groupId,
    from_member_id: input.from_member_id,
    to_member_id: input.to_member_id,
    amount: Number(input.amount.toFixed(2)),
    note: trimmedNote,
    paid_on: input.paid_on,
    status: input.status,
    created_by: input.created_by ?? null,
    confirmed_by: input.status === "confirmed" ? input.created_by ?? null : null,
    created_at: new Date().toISOString(),
  };
  const cached = getLocalPayments(groupId);
  setLocalPayments(groupId, [created, ...cached]);
  broadcastLocalUpdate(groupId);
  return created;
}

export async function confirmPayment(
  groupId: string,
  paymentId: string,
  confirmedByUserId?: string | null
): Promise<void> {
  if (!groupId || !paymentId) return;

  if (isSupabaseConfigured() && supabase) {
    const { error } = await supabase
      .from("payments")
      .update({
        status: "confirmed",
        confirmed_by: confirmedByUserId ?? null,
      })
      .eq("group_id", groupId)
      .eq("id", paymentId);
    if (error) {
      throw new Error(error.message);
    }
  }

  const cached = getLocalPayments(groupId).map((p) =>
    p.id === paymentId
      ? {
          ...p,
          status: "confirmed" as const,
          confirmed_by: confirmedByUserId ?? null,
        }
      : p
  );
  setLocalPayments(groupId, cached);
  if (!isSupabaseConfigured()) {
    broadcastLocalUpdate(groupId);
  }
}

export async function deletePayment(
  groupId: string,
  paymentId: string
): Promise<void> {
  if (!groupId || !paymentId) return;

  if (isSupabaseConfigured() && supabase) {
    const { error } = await supabase
      .from("payments")
      .delete()
      .eq("group_id", groupId)
      .eq("id", paymentId);
    if (error) {
      throw new Error(error.message);
    }
  }

  const cached = getLocalPayments(groupId).filter((p) => p.id !== paymentId);
  setLocalPayments(groupId, cached);
  if (!isSupabaseConfigured()) {
    broadcastLocalUpdate(groupId);
  }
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
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "group_members",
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
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payments",
          filter: `group_id=eq.${groupId}`,
        },
        () => callback()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "groups",
          filter: `id=eq.${groupId}`,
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
