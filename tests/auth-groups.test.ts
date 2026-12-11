import test from "node:test";
import assert from "node:assert/strict";
import {
  isPublicAuthPath,
  sanitizeRedirectPath,
  validatePassword,
  normalizeInviteCode,
  canManageGroupMembers,
  canEditGroupSettings,
  canChangeMemberRoles,
  canConfirmPayments,
  canEditDay,
  canResetDay,
  canLeaveGroup,
  canRemoveMember,
  getGroupStorageKey,
  MIN_PASSWORD_LENGTH,
} from "../src/lib/authUtils";
import { getTodayInIST, isTodayInIST } from "../src/lib/dateUtils";

test("isPublicAuthPath allows auth routes and blocks app routes", () => {
  assert.equal(isPublicAuthPath("/login"), true);
  assert.equal(isPublicAuthPath("/forgot-password"), true);
  assert.equal(isPublicAuthPath("/reset-password"), true);
  assert.equal(isPublicAuthPath("/auth/callback"), true);
  assert.equal(isPublicAuthPath("/auth/confirm"), true);

  assert.equal(isPublicAuthPath("/"), false);
  assert.equal(isPublicAuthPath("/weekly"), false);
  assert.equal(isPublicAuthPath("/members"), false);
  assert.equal(isPublicAuthPath("/history"), false);
  assert.equal(isPublicAuthPath("/onboarding"), false);
});

test("sanitizeRedirectPath prevents open redirects", () => {
  assert.equal(sanitizeRedirectPath(null), "/");
  assert.equal(sanitizeRedirectPath(""), "/");
  assert.equal(sanitizeRedirectPath("/reset-password"), "/reset-password");
  assert.equal(sanitizeRedirectPath("/members?tab=1"), "/members?tab=1");
  assert.equal(sanitizeRedirectPath("https://evil.example"), "/");
  assert.equal(sanitizeRedirectPath("//evil.example"), "/");
  assert.equal(sanitizeRedirectPath("/\\evil.example"), "/");
});

test("validatePassword enforces minimum length 8", () => {
  assert.equal(MIN_PASSWORD_LENGTH, 8);
  assert.ok(validatePassword("short"));
  assert.ok(validatePassword("1234567"));
  assert.equal(validatePassword("12345678"), null);
  assert.equal(validatePassword("strong-pass-123"), null);
});

test("normalizeInviteCode trims and uppercases", () => {
  assert.equal(normalizeInviteCode("  ab12cd  "), "AB12CD");
  assert.equal(normalizeInviteCode("xyz9"), "XYZ9");
});

test("canManageGroupMembers restricts management to owner and admin", () => {
  assert.equal(canManageGroupMembers("owner"), true);
  assert.equal(canManageGroupMembers("admin"), true);
  assert.equal(canManageGroupMembers("member"), false);
  assert.equal(canManageGroupMembers(null), false);
  assert.equal(canManageGroupMembers(undefined), false);
});

test("getGroupStorageKey scopes keys per group", () => {
  assert.equal(
    getGroupStorageKey("fuelfair_members_v3", "group-1"),
    "fuelfair_members_v3_group-1"
  );
  assert.notEqual(
    getGroupStorageKey("fuelfair_totals_v3", "g1"),
    getGroupStorageKey("fuelfair_totals_v3", "g2")
  );
});

test("getTodayInIST and isTodayInIST compute Asia/Kolkata date across UTC midnight boundary", () => {
  // 2026-12-10T18:30:00Z is 2026-12-11T00:00:00+05:30 in IST
  const istMidnight = new Date("2026-12-10T18:30:00.000Z");
  assert.equal(getTodayInIST(istMidnight), "2026-12-11");
  assert.equal(isTodayInIST("2026-12-11", istMidnight), true);
  assert.equal(isTodayInIST("2026-12-10", istMidnight), false);

  // 2026-12-10T18:29:59Z is 2026-12-10T23:59:59+05:30 in IST
  const justBeforeIstMidnight = new Date("2026-12-10T18:29:59.000Z");
  assert.equal(getTodayInIST(justBeforeIstMidnight), "2026-12-10");
});

test("role permission helpers enforce owner/admin/member boundaries", () => {
  assert.equal(canEditGroupSettings("owner"), true);
  assert.equal(canEditGroupSettings("admin"), true);
  assert.equal(canEditGroupSettings("member"), false);

  assert.equal(canChangeMemberRoles("owner"), true);
  assert.equal(canChangeMemberRoles("admin"), false);
  assert.equal(canChangeMemberRoles("member"), false);

  assert.equal(canConfirmPayments("owner"), true);
  assert.equal(canConfirmPayments("admin"), true);
  assert.equal(canConfirmPayments("member"), false);

  assert.equal(canResetDay("owner"), true);
  assert.equal(canResetDay("admin"), true);
  assert.equal(canResetDay("member"), false);

  assert.equal(canLeaveGroup("owner"), false);
  assert.equal(canLeaveGroup("admin"), true);
  assert.equal(canLeaveGroup("member"), true);
});

test("canEditDay restricts regular members to today in IST while admins/owners edit any date", () => {
  assert.equal(canEditDay("owner", "2026-12-01", "2026-12-11"), true);
  assert.equal(canEditDay("admin", "2026-12-01", "2026-12-11"), true);
  assert.equal(canEditDay("member", "2026-12-11", "2026-12-11"), true);
  assert.equal(canEditDay("member", "2026-12-10", "2026-12-11"), false);
  assert.equal(canEditDay("member", "2026-12-12", "2026-12-11"), false);
  assert.equal(canEditDay(null, "2026-12-11", "2026-12-11"), false);
});

test("canRemoveMember enforces hierarchy rules", () => {
  assert.equal(canRemoveMember("owner", "admin"), true);
  assert.equal(canRemoveMember("owner", "member"), true);
  assert.equal(canRemoveMember("owner", "owner"), false);

  assert.equal(canRemoveMember("admin", "member"), true);
  assert.equal(canRemoveMember("admin", "admin"), false);
  assert.equal(canRemoveMember("admin", "owner"), false);

  assert.equal(canRemoveMember("member", "member"), false);
});
