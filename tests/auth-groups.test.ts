import test from "node:test";
import assert from "node:assert/strict";
import {
  isPublicAuthPath,
  sanitizeRedirectPath,
  validatePassword,
  normalizeInviteCode,
  canManageGroupMembers,
  getGroupStorageKey,
  canClaimMember,
  MIN_PASSWORD_LENGTH,
} from "../src/lib/authUtils";
import type { Member } from "../src/lib/types";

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

test("canClaimMember allows claiming only unlinked members when user has not claimed yet", () => {
  const unlinked: Member = {
    id: "m1",
    name: "Rohan",
    is_car_owner: false,
    is_active: true,
    user_id: null,
  };
  const linked: Member = {
    id: "m2",
    name: "Priya",
    is_car_owner: false,
    is_active: true,
    user_id: "user-2",
  };

  assert.equal(canClaimMember(unlinked, "user-1", false), true);
  assert.equal(canClaimMember(unlinked, "user-1", true), false);
  assert.equal(canClaimMember(unlinked, null, false), false);
  assert.equal(canClaimMember(linked, "user-1", false), false);
});
