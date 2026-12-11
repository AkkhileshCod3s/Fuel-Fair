import { GroupRole } from "./types";
import { getTodayInIST } from "./dateUtils";

export const MIN_PASSWORD_LENGTH = 8;

const PUBLIC_AUTH_EXACT_PATHS = new Set([
  "/login",
  "/forgot-password",
  "/reset-password",
]);

/**
 * Returns true for routes that do not require an authenticated session.
 */
export function isPublicAuthPath(pathname: string): boolean {
  if (PUBLIC_AUTH_EXACT_PATHS.has(pathname)) return true;
  if (pathname === "/auth" || pathname.startsWith("/auth/")) return true;
  return false;
}

/**
 * Sanitizes post-auth redirect targets to safe relative paths within this app.
 */
export function sanitizeRedirectPath(next: string | null | undefined): string {
  if (!next) return "/";
  const trimmed = next.trim();
  if (!trimmed.startsWith("/")) return "/";
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return "/";
  return trimmed;
}

/**
 * Validates password against minimum length requirements. Returns an error message or null.
 */
export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }
  return null;
}

/**
 * Normalizes a user-entered group invite code.
 */
export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * Returns true if the role permits managing carpool members and group settings.
 */
export function canManageGroupMembers(role: GroupRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

/**
 * Returns true if the role permits editing group settings (name & fuel defaults).
 */
export function canEditGroupSettings(role: GroupRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

/**
 * Returns true if the role permits promoting/demoting members (owner only).
 */
export function canChangeMemberRoles(role: GroupRole | null | undefined): boolean {
  return role === "owner";
}

/**
 * Returns true if the role permits confirming or rejecting payments.
 */
export function canConfirmPayments(role: GroupRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

/**
 * Returns true if the user with `role` can edit attendance/fuel for `dateStr`.
 * Owners/admins can edit any date; regular members can edit today in Asia/Kolkata only.
 */
export function canEditDay(
  role: GroupRole | null | undefined,
  dateStr: string,
  todayIST: string = getTodayInIST()
): boolean {
  if (role === "owner" || role === "admin") return true;
  if (role === "member") return dateStr === todayIST;
  return false;
}

/**
 * Returns true if the user with `role` can reset (delete) a day's records.
 */
export function canResetDay(role: GroupRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

/**
 * Returns true if the user can leave the group (non-owners only).
 */
export function canLeaveGroup(role: GroupRole | null | undefined): boolean {
  return role === "admin" || role === "member";
}

/**
 * Returns true if `callerRole` can remove a member holding `targetRole`.
 */
export function canRemoveMember(
  callerRole: GroupRole | null | undefined,
  targetRole: GroupRole | null | undefined
): boolean {
  if (targetRole === "owner") return false;
  if (callerRole === "owner") return targetRole === "admin" || targetRole === "member";
  if (callerRole === "admin") return targetRole === "member";
  return false;
}

/**
 * Builds a group-scoped localStorage key.
 */
export function getGroupStorageKey(baseKey: string, groupId: string): string {
  return `${baseKey}_${groupId}`;
}
