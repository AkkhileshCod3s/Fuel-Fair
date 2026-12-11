import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateDaySplit,
  compileWeekSummary,
  aggregateWeekAttendance,
  calculateFuelExpense,
  DEFAULT_FUEL_COST,
} from "../src/lib/calculations";
import { Member, DailyAttendance, DailyTotals } from "../src/lib/types";

const members: Member[] = [
  { id: "1", name: "Rohan", is_car_owner: true, is_active: true },
  { id: "2", name: "Aarav", is_car_owner: false, is_active: true },
  { id: "3", name: "Priya", is_car_owner: false, is_active: true },
];

test("DEFAULT_FUEL_COST is 250", () => {
  assert.equal(DEFAULT_FUEL_COST, 250);
});

test("calculateFuelExpense: (40 km / 16 kmpl) * 100 = 250", () => {
  const cost = calculateFuelExpense(40, 16, 100);
  assert.equal(cost, 250);
});

test("calculateFuelExpense: (50 km / 15 kmpl) * 105 = 350", () => {
  const cost = calculateFuelExpense(50, 15, 105);
  assert.equal(cost, 350);
});

test("calculateFuelExpense handles 0 distance or 0 mileage gracefully", () => {
  assert.equal(calculateFuelExpense(0, 16, 100), 0);
  assert.equal(calculateFuelExpense(40, 0, 100), 0);
  assert.equal(calculateFuelExpense(40, 16, 0), 0);
});

test("Dynamic fuel cost calculation split among 3 present members", () => {
  const dynamicCost = calculateFuelExpense(60, 15, 100);
  assert.equal(dynamicCost, 400);

  const attendance = { "1": true, "2": true, "3": true };
  const split = calculateDaySplit("2026-09-15", members, attendance, dynamicCost);

  assert.equal(split.is_holiday, false);
  assert.equal(split.present_count, 3);
  assert.equal(split.total_cost, 400);
  assert.equal(split.cost_per_person, 133.33);
  assert.equal(split.attendanceMap["1"].cost_share, 133.33);
  assert.equal(split.attendanceMap["2"].cost_share, 133.33);
  assert.equal(split.attendanceMap["3"].cost_share, 133.33);
});

test("Three members present: ₹250 / 3 = ₹83.33 each", () => {
  const attendance = { "1": true, "2": true, "3": true };
  const split = calculateDaySplit("2026-09-15", members, attendance, 250);

  assert.equal(split.is_holiday, false);
  assert.equal(split.present_count, 3);
  assert.equal(split.total_cost, 250);
  assert.equal(split.cost_per_person, 83.33);
  assert.equal(split.attendanceMap["1"].cost_share, 83.33);
  assert.equal(split.attendanceMap["2"].cost_share, 83.33);
  assert.equal(split.attendanceMap["3"].cost_share, 83.33);
});

test("Two members present, one absent: ₹250 / 2 = ₹125 each, absent = 0", () => {
  const attendance = { "1": true, "2": true, "3": false };
  const split = calculateDaySplit("2026-09-15", members, attendance, 250);

  assert.equal(split.is_holiday, false);
  assert.equal(split.present_count, 2);
  assert.equal(split.total_cost, 250);
  assert.equal(split.cost_per_person, 125);
  assert.equal(split.attendanceMap["1"].cost_share, 125);
  assert.equal(split.attendanceMap["2"].cost_share, 125);
  assert.equal(split.attendanceMap["3"].cost_share, 0);
  assert.equal(split.attendanceMap["3"].is_present, false);
});

test("Only one member present: absorbs full ₹250 alone", () => {
  const attendance = { "1": true, "2": false, "3": false };
  const split = calculateDaySplit("2026-09-15", members, attendance, 250);

  assert.equal(split.is_holiday, false);
  assert.equal(split.present_count, 1);
  assert.equal(split.total_cost, 250);
  assert.equal(split.cost_per_person, 250);
  assert.equal(split.attendanceMap["1"].cost_share, 250);
  assert.equal(split.attendanceMap["2"].cost_share, 0);
  assert.equal(split.attendanceMap["3"].cost_share, 0);
});

test("Zero entered fuel cost stays zero (no silent 250 default)", () => {
  const attendance = { "1": true, "2": true, "3": true };
  const split = calculateDaySplit("2026-09-15", members, attendance, 0);

  assert.equal(split.is_holiday, false);
  assert.equal(split.present_count, 3);
  assert.equal(split.total_cost, 0);
  assert.equal(split.cost_per_person, 0);
  assert.equal(split.attendanceMap["1"].cost_share, 0);
  assert.equal(split.attendanceMap["2"].cost_share, 0);
  assert.equal(split.attendanceMap["3"].cost_share, 0);
});

test("Zero members present: Holiday / No Travel, cost = 0", () => {
  const attendance = { "1": false, "2": false, "3": false };
  const split = calculateDaySplit("2026-09-15", members, attendance, 250);

  assert.equal(split.is_holiday, true);
  assert.equal(split.present_count, 0);
  assert.equal(split.total_cost, 0);
  assert.equal(split.cost_per_person, 0);
  assert.equal(split.attendanceMap["1"].cost_share, 0);
  assert.equal(split.attendanceMap["2"].cost_share, 0);
  assert.equal(split.attendanceMap["3"].cost_share, 0);
});

test("Weekly compilation correctly sums shares and computes owedToOwner", () => {
  const attendances: DailyAttendance[] = [
    { date: "2026-09-14", member_id: "1", is_present: true, cost_share: 83.33 },
    { date: "2026-09-14", member_id: "2", is_present: true, cost_share: 83.33 },
    { date: "2026-09-14", member_id: "3", is_present: true, cost_share: 83.33 },
    { date: "2026-09-15", member_id: "1", is_present: true, cost_share: 125 },
    { date: "2026-09-15", member_id: "2", is_present: false, cost_share: 0 },
    { date: "2026-09-15", member_id: "3", is_present: true, cost_share: 125 },
  ];

  const dayTotalsMap: Record<string, DailyTotals> = {
    "2026-09-14": { date: "2026-09-14", total_cost: 250, present_count: 3, is_holiday: false },
    "2026-09-15": { date: "2026-09-15", total_cost: 250, present_count: 2, is_holiday: false },
  };

  const summary = compileWeekSummary("2026-09-14", members, attendances, dayTotalsMap);

  assert.equal(summary.grandTotal, 500);
  assert.equal(summary.days.length, 7);
  assert.equal(summary.weekEnd, "2026-09-20");
  const rohan = summary.membersBreakdown.find((m) => m.member.id === "1");
  const aarav = summary.membersBreakdown.find((m) => m.member.id === "2");
  const priya = summary.membersBreakdown.find((m) => m.member.id === "3");

  assert.equal(rohan?.totalOwed, 208.33);
  assert.equal(rohan?.reimbursementToOwner, 0);

  assert.equal(aarav?.totalOwed, 83.33);
  assert.equal(aarav?.reimbursementToOwner, 83.33);

  assert.equal(priya?.totalOwed, 208.33);
  assert.equal(priya?.reimbursementToOwner, 208.33);
});

test("aggregateWeekAttendance sums multi-day shares into single row per member (e.g. 40 + 40 + 50 + 50 = 180)", () => {
  const testMembers: Member[] = [
    { id: "m1", name: "Akhilesh", is_car_owner: true, is_active: true },
    { id: "m2", name: "Lovish", is_car_owner: false, is_active: true },
  ];

  const attendances: DailyAttendance[] = [
    { date: "2026-09-14", member_id: "m1", is_present: true, cost_share: 40 },
    { date: "2026-09-14", member_id: "m2", is_present: true, cost_share: 40 },
    { date: "2026-09-15", member_id: "m1", is_present: true, cost_share: 40 },
    { date: "2026-09-15", member_id: "m2", is_present: true, cost_share: 40 },
    { date: "2026-09-16", member_id: "m1", is_present: true, cost_share: 50 },
    { date: "2026-09-16", member_id: "m2", is_present: true, cost_share: 50 },
    { date: "2026-09-17", member_id: "m1", is_present: true, cost_share: 50 },
    { date: "2026-09-17", member_id: "m2", is_present: true, cost_share: 50 },
    { date: "2026-09-18", member_id: "m1", is_present: false, cost_share: 0 },
    { date: "2026-09-18", member_id: "m2", is_present: false, cost_share: 0 },
  ];

  const result = aggregateWeekAttendance("2026-09-14", testMembers, attendances);

  assert.equal(result.members.length, 2);
  const akhilesh = result.members.find((m) => m.memberName === "Akhilesh");
  const lovish = result.members.find((m) => m.memberName === "Lovish");

  assert.equal(akhilesh?.totalOwed, 180);
  assert.equal(lovish?.totalOwed, 180);
  assert.equal(result.grandTotal, 360);
});

test("aggregateWeekAttendance deduplicates duplicate members and maps duplicate attendance IDs", () => {
  const testMembers: Member[] = [
    { id: "m1_old", name: "Akhilesh", is_car_owner: false, is_active: false },
    { id: "m1_new", name: "Akhilesh", is_car_owner: false, is_active: true },
    { id: "m2", name: "Milap", is_car_owner: true, is_active: true },
  ];

  const attendances: DailyAttendance[] = [
    { date: "2026-09-14", member_id: "m1_old", is_present: true, cost_share: 60 },
    { date: "2026-09-15", member_id: "m1_new", is_present: true, cost_share: 60 },
    { date: "2026-09-14", member_id: "m2", is_present: true, cost_share: 60 },
    { date: "2026-09-15", member_id: "m2", is_present: true, cost_share: 60 },
  ];

  const result = aggregateWeekAttendance("2026-09-14", testMembers, attendances);

  assert.equal(result.members.length, 2);
  const akhilesh = result.members.find((m) => m.memberName === "Akhilesh");
  assert.equal(akhilesh?.totalOwed, 120);
});
