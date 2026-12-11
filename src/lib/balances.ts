import type { DailyAttendance, Member, Payment } from "./types";

export interface MemberBalance {
  member: Member;
  fuelShare: number;
  totalOwed: number;
  confirmedPaid: number;
  confirmedReceived: number;
  pendingPaid: number;
  balance: number;
}

export interface BalanceTransfer {
  fromMember: Member;
  toMember: Member;
  amount: number;
}

export interface GroupBalancesResult {
  carOwner: Member | null;
  memberBalances: MemberBalance[];
  transfers: BalanceTransfer[];
  totalOwedAll: number;
  totalConfirmedPaid: number;
  totalPending: number;
  totalOutstanding: number;
}

export interface BalancePeriodFilter {
  startDate?: string;
  endDate?: string;
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function isWithinPeriod(
  dateStr: string,
  period?: BalancePeriodFilter
): boolean {
  if (!period) return true;
  if (period.startDate && dateStr < period.startDate) return false;
  if (period.endDate && dateStr > period.endDate) return false;
  return true;
}

/**
 * Computes per-member balances (total owed from attendance cost shares minus confirmed payments)
 * and pairwise settlement transfers ("who owes whom and how much").
 */
export function calculateBalances(
  members: Member[],
  attendances: DailyAttendance[],
  payments: Payment[],
  period?: BalancePeriodFilter
): GroupBalancesResult {
  const carOwner =
    members.find((m) => m.is_car_owner && m.is_active) ??
    members.find((m) => m.is_car_owner) ??
    null;

  const filteredAttendances = attendances.filter((a) =>
    isWithinPeriod(a.date, period)
  );
  const filteredPayments = payments.filter((p) =>
    isWithinPeriod(p.paid_on, period)
  );

  const shareByMember = new Map<string, number>();
  for (const att of filteredAttendances) {
    if (!att.is_present) continue;
    const share = Number(att.cost_share) || 0;
    shareByMember.set(
      att.member_id,
      (shareByMember.get(att.member_id) ?? 0) + share
    );
  }

  const confirmedPaidByMember = new Map<string, number>();
  const confirmedReceivedByMember = new Map<string, number>();
  const pendingPaidByMember = new Map<string, number>();

  for (const p of filteredPayments) {
    const amt = Number(p.amount) || 0;
    if (amt <= 0) continue;
    if (p.status === "confirmed") {
      confirmedPaidByMember.set(
        p.from_member_id,
        (confirmedPaidByMember.get(p.from_member_id) ?? 0) + amt
      );
      confirmedReceivedByMember.set(
        p.to_member_id,
        (confirmedReceivedByMember.get(p.to_member_id) ?? 0) + amt
      );
    } else if (p.status === "pending") {
      pendingPaidByMember.set(
        p.from_member_id,
        (pendingPaidByMember.get(p.from_member_id) ?? 0) + amt
      );
    }
  }

  const memberBalances: MemberBalance[] = [];
  const transfers: BalanceTransfer[] = [];

  let totalOwedAll = 0;
  let totalConfirmedPaid = 0;
  let totalPending = 0;
  let totalOutstanding = 0;

  for (const member of members) {
    const fuelShare = round2(shareByMember.get(member.id) ?? 0);
    const confirmedPaid = round2(confirmedPaidByMember.get(member.id) ?? 0);
    const confirmedReceived = round2(
      confirmedReceivedByMember.get(member.id) ?? 0
    );
    const pendingPaid = round2(pendingPaidByMember.get(member.id) ?? 0);

    const hasActivity =
      fuelShare > 0 ||
      confirmedPaid > 0 ||
      confirmedReceived > 0 ||
      pendingPaid > 0;
    if (!member.is_active && !hasActivity) {
      continue;
    }

    // Car owner paid the fuel out of pocket, so they do not owe reimbursement.
    const totalOwed = member.is_car_owner ? 0 : fuelShare;
    const balance = round2(totalOwed - confirmedPaid);

    memberBalances.push({
      member,
      fuelShare,
      totalOwed,
      confirmedPaid,
      confirmedReceived,
      pendingPaid,
      balance,
    });

    totalOwedAll += totalOwed;
    totalConfirmedPaid += confirmedPaid;
    totalPending += pendingPaid;

    if (!member.is_car_owner && carOwner && member.id !== carOwner.id) {
      if (balance > 0.005) {
        transfers.push({
          fromMember: member,
          toMember: carOwner,
          amount: balance,
        });
        totalOutstanding += balance;
      } else if (balance < -0.005) {
        const refund = round2(Math.abs(balance));
        transfers.push({
          fromMember: carOwner,
          toMember: member,
          amount: refund,
        });
        totalOutstanding -= refund;
      }
    }
  }

  return {
    carOwner,
    memberBalances,
    transfers,
    totalOwedAll: round2(totalOwedAll),
    totalConfirmedPaid: round2(totalConfirmedPaid),
    totalPending: round2(totalPending),
    totalOutstanding: round2(totalOutstanding),
  };
}
