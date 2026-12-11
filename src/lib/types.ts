export interface Member {
  id: string;
  name: string;
  is_car_owner: boolean;
  created_at?: string;
  is_active: boolean;
}

export interface DailyAttendance {
  id?: string;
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
