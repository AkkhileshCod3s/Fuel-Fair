import test from "node:test";
import assert from "node:assert/strict";
import { calculateBalances } from "../src/lib/balances";
import type { DailyAttendance, Member, Payment } from "../src/lib/types";

const rohan: Member = {
  id: "m-owner",
  name: "Rohan",
  is_car_owner: true,
  is_active: true,
};

const aarav: Member = {
  id: "m-aarav",
  name: "Aarav",
  is_car_owner: false,
  is_active: true,
};

const priya: Member = {
  id: "m-priya",
  name: "Priya",
  is_car_owner: false,
  is_active: true,
};

const archivedRider: Member = {
  id: "m-old",
  name: "Old Member",
  is_car_owner: false,
  is_active: false,
};

test("calculateBalances computes owed minus confirmed payments and excludes pending from settled balance", () => {
  const attendances: DailyAttendance[] = [
    { date: "2026-12-07", member_id: "m-owner", is_present: true, cost_share: 100 },
    { date: "2026-12-07", member_id: "m-aarav", is_present: true, cost_share: 100 },
    { date: "2026-12-07", member_id: "m-priya", is_present: true, cost_share: 100 },
    { date: "2026-12-08", member_id: "m-owner", is_present: true, cost_share: 150 },
    { date: "2026-12-08", member_id: "m-aarav", is_present: true, cost_share: 150 },
    { date: "2026-12-08", member_id: "m-priya", is_present: false, cost_share: 0 },
  ];

  const payments: Payment[] = [
    {
      id: "p1",
      group_id: "g1",
      from_member_id: "m-aarav",
      to_member_id: "m-owner",
      amount: 100,
      note: "UPI",
      paid_on: "2026-12-08",
      status: "confirmed",
      created_by: "u2",
      confirmed_by: "u1",
    },
    {
      id: "p2",
      group_id: "g1",
      from_member_id: "m-priya",
      to_member_id: "m-owner",
      amount: 100,
      note: "Pending check",
      paid_on: "2026-12-08",
      status: "pending",
      created_by: "u3",
      confirmed_by: null,
    },
  ];

  const result = calculateBalances(
    [rohan, aarav, priya, archivedRider],
    attendances,
    payments
  );

  assert.equal(result.carOwner?.id, "m-owner");
  // Inactive member with zero activity is omitted
  assert.equal(result.memberBalances.length, 3);

  const ownerBal = result.memberBalances.find((b) => b.member.id === "m-owner");
  const aaravBal = result.memberBalances.find((b) => b.member.id === "m-aarav");
  const priyaBal = result.memberBalances.find((b) => b.member.id === "m-priya");

  assert.equal(ownerBal?.totalOwed, 0);
  assert.equal(ownerBal?.confirmedReceived, 100);
  assert.equal(ownerBal?.balance, 0);

  assert.equal(aaravBal?.totalOwed, 250);
  assert.equal(aaravBal?.confirmedPaid, 100);
  assert.equal(aaravBal?.balance, 150);

  assert.equal(priyaBal?.totalOwed, 100);
  assert.equal(priyaBal?.confirmedPaid, 0);
  assert.equal(priyaBal?.pendingPaid, 100);
  assert.equal(priyaBal?.balance, 100);

  assert.equal(result.totalOwedAll, 350);
  assert.equal(result.totalConfirmedPaid, 100);
  assert.equal(result.totalPending, 100);
  assert.equal(result.totalOutstanding, 250);

  assert.equal(result.transfers.length, 2);
  assert.deepEqual(
    result.transfers.map((t) => ({
      from: t.fromMember.id,
      to: t.toMember.id,
      amount: t.amount,
    })),
    [
      { from: "m-aarav", to: "m-owner", amount: 150 },
      { from: "m-priya", to: "m-owner", amount: 100 },
    ]
  );
});

test("calculateBalances handles overpayments by reversing transfer direction and supports period filtering", () => {
  const attendances: DailyAttendance[] = [
    { date: "2026-11-20", member_id: "m-aarav", is_present: true, cost_share: 200 },
    { date: "2026-12-08", member_id: "m-aarav", is_present: true, cost_share: 100 },
  ];

  const payments: Payment[] = [
    {
      id: "p1",
      group_id: "g1",
      from_member_id: "m-aarav",
      to_member_id: "m-owner",
      amount: 150,
      note: null,
      paid_on: "2026-12-09",
      status: "confirmed",
      created_by: "u2",
      confirmed_by: "u1",
    },
  ];

  const decOnly = calculateBalances([rohan, aarav], attendances, payments, {
    startDate: "2026-12-01",
    endDate: "2026-12-31",
  });

  const aaravDec = decOnly.memberBalances.find((b) => b.member.id === "m-aarav");
  assert.equal(aaravDec?.totalOwed, 100);
  assert.equal(aaravDec?.confirmedPaid, 150);
  assert.equal(aaravDec?.balance, -50);
  assert.equal(decOnly.transfers.length, 1);
  assert.equal(decOnly.transfers[0].fromMember.id, "m-owner");
  assert.equal(decOnly.transfers[0].toMember.id, "m-aarav");
  assert.equal(decOnly.transfers[0].amount, 50);
});

test("calculateBalances preserves archived member with outstanding balance", () => {
  const attendances: DailyAttendance[] = [
    { date: "2026-12-01", member_id: "m-old", is_present: true, cost_share: 80 },
  ];

  const res = calculateBalances([rohan, archivedRider], attendances, []);
  const oldBal = res.memberBalances.find((b) => b.member.id === "m-old");
  assert.equal(oldBal?.balance, 80);
  assert.equal(res.transfers.length, 1);
  assert.equal(res.transfers[0].fromMember.id, "m-old");
});
