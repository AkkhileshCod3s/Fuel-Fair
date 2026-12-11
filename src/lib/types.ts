export type GroupRole = "owner" | "admin" | "member";

export interface Profile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at?: string;
}

export interface Group {
  id: string;
  name: string;
  owner_id: string | null;
  invite_code: string;
  created_at?: string;
}

export interface GroupWithRole extends Group {
  role: GroupRole;
  joined_at?: string;
}

export interface Member {
  id: string;
  group_id?: string;
  user_id?: string | null;
  linked_account_name?: string | null;
  name: string;
  is_car_owner: boolean;
  created_at?: string;
  is_active: boolean;
}

export interface DailyAttendance {
  id?: string;
  group_id?: string;
  date: string;
  member_id: string;
  is_present: boolean;
  cost_share: number;
  created_at?: string;
}

export interface FuelParams {
  distance_km: number;
  mileage_kmpl: number;
  petrol_price: number;
}

export interface DailyTotals {
  id?: string;
  group_id?: string;
  date: string;
  total_cost: number;
  present_count: number;
  is_holiday: boolean;
  distance_km?: number;
  mileage_kmpl?: number;
  petrol_price?: number;
}

export interface DaySplitResult {
  date: string;
  total_cost: number;
  present_count: number;
  is_holiday: boolean;
  cost_per_person: number;
  attendanceMap: Record<string, { is_present: boolean; cost_share: number }>;
}

export interface MemberWeekBreakdown {
  member: Member;
  dailyShares: Record<string, number>;
  totalOwed: number;
  reimbursementToOwner: number;
}

export interface WeekSummaryData {
  weekStart: string;
  weekEnd: string;
  days: string[];
  dayTotals: Record<string, DailyTotals>;
  membersBreakdown: MemberWeekBreakdown[];
  carOwner: Member | null;
  grandTotal: number;
}
