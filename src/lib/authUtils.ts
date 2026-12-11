import { GroupRole, Member } from "./types";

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
 * Builds a group-scoped localStorage key.
 */
export function getGroupStorageKey(baseKey: string, groupId: string): string {
  return `${baseKey}_${groupId}`;
}

/**
 * Determines whether the signed-in user can claim an unlinked member entry.
 */
export function canClaimMember(
  member: Member,
  currentUserId: string | null | undefined,
  alreadyClaimedByUser: boolean
): boolean {
  if (!currentUserId || alreadyClaimedByUser) return false;
  return !member.user_id;
}
