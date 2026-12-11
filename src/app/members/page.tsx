"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { Navigation } from "../../components/Navigation";
import { useGroup } from "../../components/GroupProvider";
import {
  fetchMembers,
  fetchGroupMembers,
  updateMember,
  setMemberActiveStatus,
  setGroupMemberRole,
  removeGroupMember,
  subscribeToGroupMembers,
} from "../../lib/store";
import {
  canManageGroupMembers,
  canEditGroupSettings,
  canChangeMemberRoles,
  canLeaveGroup,
  canRemoveMember,
} from "../../lib/authUtils";
import { Member, GroupMemberEntry, GroupWithRole } from "../../lib/types";
import {
  Users,
  Car,
  Check,
  Copy,
  KeyRound,
  Edit2,
  Trash2,
  RotateCcw,
  AlertTriangle,
  AlertCircle,
  Settings,
  Shield,
  LogOut,
  Save,
} from "lucide-react";

export default function MembersPage() {
  const {
    user,
    activeGroup,
    activeGroupId,
    loading: groupLoading,
    updateGroupSettings,
    leaveGroup,
  } = useGroup();

  const [members, setMembers] = useState<Member[]>([]);
  const [groupMembers, setGroupMembers] = useState<GroupMemberEntry[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Confirmations
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(
    null
  );
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const canManage = canManageGroupMembers(activeGroup?.role);
  const canEditSettings = canEditGroupSettings(activeGroup?.role);
  const canChangeRoles = canChangeMemberRoles(activeGroup?.role);
  const allowLeave = canLeaveGroup(activeGroup?.role);

  const loadData = useCallback(async (groupId: string) => {
    try {
      const [list, gmList] = await Promise.all([
        fetchMembers(groupId),
        fetchGroupMembers(groupId),
      ]);
      setMembers(list);
      setGroupMembers(gmList);
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeGroupId) return;
    const timer = setTimeout(() => {
      setLoading(true);
      void loadData(activeGroupId);
    }, 0);

    const unsubscribe = subscribeToGroupMembers(activeGroupId, () => {
      void loadData(activeGroupId);
    });

    const handleFocus = () => {
      void loadData(activeGroupId);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void loadData(activeGroupId);
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [activeGroupId, loadData]);

  const groupMemberByUserId = useMemo(
    () => new Map(groupMembers.map((gm) => [gm.user_id, gm])),
    [groupMembers]
  );

  const handleCopyInviteCode = async () => {
    if (!activeGroup?.invite_code) return;
    try {
      await navigator.clipboard.writeText(activeGroup.invite_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  const handleStartEdit = (member: Member) => {
    if (!canManage) return;
    setEditingId(member.id);
    setEditingName(member.name);
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed || !activeGroupId || !canManage) return;

    setError(null);
    setProcessing(true);
    try {
      await updateMember(activeGroupId, id, { name: trimmed });
      setEditingId(null);
      await loadData(activeGroupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update member.");
    } finally {
      setProcessing(false);
    }
  };

  const handleSetOwner = async (id: string) => {
    if (!activeGroupId || !canManage) return;
    setError(null);
    setProcessing(true);
    try {
      await updateMember(activeGroupId, id, { is_car_owner: true });
      await loadData(activeGroupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to set car owner.");
    } finally {
      setProcessing(false);
    }
  };

  const handleToggleRole = async (
    targetUserId: string,
    currentRole: "admin" | "member"
  ) => {
    if (!activeGroupId || !canChangeRoles || processing) return;
    const nextRole = currentRole === "admin" ? "member" : "admin";
    setError(null);
    setProcessing(true);
    try {
      await setGroupMemberRole(activeGroupId, targetUserId, nextRole);
      await loadData(activeGroupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update role.");
    } finally {
      setProcessing(false);
    }
  };

  const handleRemoveUserMember = async (targetUserId: string) => {
    if (!activeGroupId || processing) return;
    setError(null);
    setProcessing(true);
    try {
      await removeGroupMember(activeGroupId, targetUserId);
      setConfirmRemoveUserId(null);
      await loadData(activeGroupId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove group member."
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleToggleActive = async (id: string, currentActive: boolean) => {
    if (!activeGroupId || !canManage) return;
    setError(null);
    setProcessing(true);
    try {
      await setMemberActiveStatus(activeGroupId, id, !currentActive);
      await loadData(activeGroupId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update member status."
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (!activeGroupId || !allowLeave || processing) return;
    setError(null);
    setProcessing(true);
    try {
      await leaveGroup(activeGroupId);
      setConfirmLeaveOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to leave group.");
    } finally {
      setProcessing(false);
    }
  };

  const activeMembers = members.filter((m) => m.is_active);
  const inactiveMembers = members.filter((m) => !m.is_active);

  return (
    <div className="min-h-screen flex flex-col bg-transparent">
      <Navigation />

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-5 pb-mobile-nav flex flex-col gap-5">
        <div className="flex items-center justify-between p-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 backdrop-blur-md shadow-xl">
          <div>
            <span className="text-xs font-heading uppercase tracking-widest text-[var(--accent-amber)] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Carpool Roster
            </span>
            <h1 className="text-lg font-heading font-bold text-[var(--text-main)] mt-0.5">
              Group Members & Settings
            </h1>
          </div>
          <div className="text-right">
            <span className="text-[11px] font-heading uppercase text-[var(--text-dim)]">
              Active
            </span>
            <p className="font-num text-sm font-bold text-[var(--accent-teal)]">
              {activeMembers.length}{" "}
              {activeMembers.length === 1 ? "Member" : "Members"}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] text-xs text-[var(--text-main)] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-[var(--accent-red)] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {canManage &&
          activeGroup?.invite_code &&
          activeGroup.invite_code !== "LOCAL" && (
            <div className="p-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl border border-[var(--accent-teal)]/40 bg-[var(--accent-teal-soft)] text-[var(--accent-teal)] flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-heading uppercase tracking-widest text-[var(--text-dim)] block">
                    Group Invite Code
                  </span>
                  <p className="font-num text-base font-extrabold tracking-widest text-[var(--text-main)]">
                    {activeGroup.invite_code}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyInviteCode}
                className="px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] hover:border-[var(--accent-amber)] text-xs font-heading font-semibold text-[var(--text-main)] flex items-center justify-center gap-1.5 transition-colors shrink-0"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--accent-teal)]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[var(--accent-amber)]" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>
          )}

        {activeGroup && (
          <GroupSettingsForm
            key={`${activeGroup.id}:${activeGroup.name}:${activeGroup.default_distance_km ?? 0}:${activeGroup.default_mileage_kmpl ?? 0}:${activeGroup.default_petrol_price ?? 0}`}
            activeGroup={activeGroup}
            canEditSettings={canEditSettings}
            onSave={(updates) => updateGroupSettings(activeGroup.id, updates)}
            onError={setError}
          />
        )}

        <div className="flex flex-col gap-2">
          <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--text-dim)] px-1">
            Active Carpool Members ({activeMembers.length})
          </h2>

          {loading || groupLoading || !activeGroupId ? (
            <div className="p-8 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-dim)]">
              Loading roster...
            </div>
          ) : activeMembers.length === 0 ? (
            <div className="p-6 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-1.5">
              <p className="text-xs font-heading font-semibold text-[var(--text-main)]">
                No active members in group.
              </p>
              <p className="text-xs text-[var(--text-dim)]">
                Share your invite code so people can join.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {activeMembers.map((member) => {
                const isEditing = editingId === member.id;
                const isLinkedToMe = Boolean(user && member.user_id === user.id);
                const accountLabel = member.linked_account_name
                  ? member.linked_account_name
                  : member.user_id
                  ? member.name
                  : null;
                const gmEntry = member.user_id
                  ? groupMemberByUserId.get(member.user_id)
                  : undefined;
                const memberRole = gmEntry?.role ?? null;
                const canRemoveThisMember = member.user_id && memberRole
                  ? canRemoveMember(activeGroup?.role, memberRole)
                  : canManage;
                const removeTooltip =
                  memberRole === "owner"
                    ? "Cannot remove the group owner"
                    : activeGroup?.role === "admin" && memberRole === "admin"
                    ? "Admins cannot remove another admin"
                    : !canManage
                    ? "Only group owner or admin can remove members"
                    : "Remove from active carpool (preserves past history)";

                return (
                  <div
                    key={member.id}
                    className="p-3.5 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] flex flex-col gap-2.5 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-heading font-bold text-sm shrink-0 border ${
                            member.is_car_owner
                              ? "bg-[var(--accent-amber-soft)] border-[var(--accent-amber)] text-[var(--accent-amber)]"
                              : "bg-[var(--bg-surface-elevated)] border-[var(--border-strong)] text-[var(--text-main)]"
                          }`}
                        >
                          {member.name.charAt(0).toUpperCase()}
                        </div>

                        {isEditing ? (
                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              className="px-2 py-1 text-sm rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent-amber)]"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(member.id)}
                              className="p-1.5 rounded-lg bg-[var(--accent-teal)] text-white hover:opacity-90"
                              aria-label="Save member name"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-heading font-semibold text-sm text-[var(--text-main)] truncate">
                                {member.name}
                              </span>
                              {member.is_car_owner && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border border-[var(--accent-amber)]/30 flex items-center gap-1">
                                  <Car className="w-2.5 h-2.5" /> Car Owner
                                </span>
                              )}
                              {memberRole && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border flex items-center gap-0.5 ${
                                    memberRole === "owner"
                                      ? "bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber)]/30"
                                      : memberRole === "admin"
                                      ? "bg-[var(--accent-teal-soft)] text-[var(--accent-teal)] border-[var(--accent-teal)]/30"
                                      : "bg-[var(--bg-app)] text-[var(--text-dim)] border-[var(--border-dim)]"
                                  }`}
                                >
                                  <Shield className="w-2.5 h-2.5" />
                                  {memberRole}
                                </span>
                              )}
                              {isLinkedToMe && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[var(--accent-teal-soft)] text-[var(--accent-teal)] border border-[var(--accent-teal)]/30">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--text-dim)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span>
                                {member.is_car_owner
                                  ? "Fuel payee • included in daily cost split"
                                  : "Carpool passenger"}
                              </span>
                              {accountLabel && (
                                <span className="text-[var(--text-dim)]">
                                  • Account:{" "}
                                  <span className="text-[var(--text-main)]/80">
                                    {accountLabel}
                                  </span>
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1.5 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-[var(--border-dim)] justify-end flex-wrap">
                          {canChangeRoles &&
                            member.user_id &&
                            (memberRole === "admin" || memberRole === "member") && (
                              <button
                                type="button"
                                disabled={processing}
                                onClick={() =>
                                  handleToggleRole(member.user_id!, memberRole)
                                }
                                className="px-2.5 py-1 text-[11px] font-heading font-medium rounded-xl border border-[var(--border-dim)] hover:border-[var(--accent-teal)] hover:text-[var(--accent-teal)] text-[var(--text-dim)] transition-colors"
                              >
                                {memberRole === "admin"
                                  ? "Demote to Member"
                                  : "Make Admin"}
                              </button>
                            )}

                          {!member.is_car_owner && (
                            <button
                              type="button"
                              disabled={processing}
                              onClick={() => handleSetOwner(member.id)}
                              className="px-2.5 py-1 text-[11px] font-heading font-medium rounded-xl border border-[var(--border-dim)] hover:border-[var(--accent-amber)] hover:text-[var(--accent-amber)] text-[var(--text-dim)] transition-colors"
                            >
                              Set Car Owner
                            </button>
                          )}

                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => handleStartEdit(member)}
                              className="p-1.5 rounded-xl border border-[var(--border-dim)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition-colors"
                              aria-label="Edit name"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={processing || !canRemoveThisMember}
                            title={removeTooltip}
                            onClick={() => {
                              if (!canRemoveThisMember) return;
                              if (member.user_id && memberRole) {
                                setConfirmRemoveUserId(member.user_id);
                              } else {
                                void handleToggleActive(member.id, true);
                              }
                            }}
                            className="p-1.5 rounded-xl border border-[var(--border-dim)] hover:border-[var(--accent-red)] text-[var(--text-dim)] hover:text-[var(--accent-red)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            aria-label="Remove member"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {member.user_id &&
                      confirmRemoveUserId === member.user_id && (
                        <div className="p-2.5 rounded-xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] flex items-center justify-between gap-2 text-xs">
                          <span className="text-[var(--text-main)]">
                            Remove <strong>{member.name}</strong> from this group? Past history will stay intact.
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={processing}
                              onClick={() =>
                                handleRemoveUserMember(member.user_id!)
                              }
                              className="px-2.5 py-1 rounded-lg bg-[var(--accent-red)] text-white font-heading font-semibold"
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveUserId(null)}
                              className="px-2.5 py-1 rounded-lg border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-dim)]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {inactiveMembers.length > 0 && (
          <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-[var(--border-dim)]">
            <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--text-dim)] px-1 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[var(--text-dim)]" />
              Archived / Inactive Members ({inactiveMembers.length})
            </h2>
            <p className="text-[11px] text-[var(--text-dim)] px-1">
              These members are excluded from current attendance, but their past attendance records and weekly calculations remain preserved.
            </p>

            <div className="flex flex-col gap-2 mt-1">
              {inactiveMembers.map((member) => (
                <div
                  key={member.id}
                  className="p-3 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)]/50 opacity-70 flex items-center justify-between"
                >
                  <span className="text-xs font-heading text-[var(--text-dim)] line-through">
                    {member.name}
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => handleToggleActive(member.id, false)}
                      className="flex items-center gap-1 text-xs font-heading font-medium text-[var(--accent-teal)] hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" /> Restore
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeGroup && activeGroup.invite_code !== "LOCAL" && (
          <div className="mt-4 pt-4 border-t border-[var(--border-dim)] flex flex-col gap-2">
            {confirmLeaveOpen ? (
              <div className="p-3.5 rounded-2xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[var(--text-main)]">
                  Leave <strong>{activeGroup.name}</strong>? Your past attendance and payment history will be kept.
                </p>
                <div className="flex items-center gap-2 shrink-0 justify-end">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => setConfirmLeaveOpen(false)}
                    className="px-3 py-1.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-xs font-heading text-[var(--text-main)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={handleLeaveGroup}
                    className="px-3 py-1.5 rounded-xl bg-[var(--accent-red)] text-white text-xs font-heading font-semibold"
                  >
                    {processing ? "Leaving..." : "Confirm Leave"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-heading font-semibold text-[var(--text-main)] block">
                    Leave Group
                  </span>
                  <span className="text-[11px] text-[var(--text-dim)]">
                    {allowLeave
                      ? "Remove yourself from this group while keeping past history."
                      : "The group owner cannot leave. Delete the group or transfer ownership first."}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!allowLeave || processing}
                  title={
                    !allowLeave
                      ? "Group owner cannot leave. Delete the group or transfer ownership first."
                      : "Leave this group"
                  }
                  onClick={() => setConfirmLeaveOpen(true)}
                  className="px-3.5 py-2 rounded-xl border border-[var(--accent-red)]/50 text-[var(--accent-red)] hover:bg-[var(--accent-red-soft)] text-xs font-heading font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed shrink-0 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Leave group
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function GroupSettingsForm({
  activeGroup,
  canEditSettings,
  onSave,
  onError,
}: {
  activeGroup: GroupWithRole;
  canEditSettings: boolean;
  onSave: (updates: {
    name?: string;
    default_distance_km?: number;
    default_mileage_kmpl?: number;
    default_petrol_price?: number;
  }) => Promise<void>;
  onError: (msg: string | null) => void;
}) {
  const [groupNameInput, setGroupNameInput] = useState(activeGroup.name);
  const [defaultDistInput, setDefaultDistInput] = useState(
    activeGroup.default_distance_km && activeGroup.default_distance_km > 0
      ? String(activeGroup.default_distance_km)
      : ""
  );
  const [defaultMileageInput, setDefaultMileageInput] = useState(
    activeGroup.default_mileage_kmpl && activeGroup.default_mileage_kmpl > 0
      ? String(activeGroup.default_mileage_kmpl)
      : ""
  );
  const [defaultPriceInput, setDefaultPriceInput] = useState(
    activeGroup.default_petrol_price && activeGroup.default_petrol_price > 0
      ? String(activeGroup.default_petrol_price)
      : ""
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings || savingSettings) return;
    onError(null);
    setSettingsSaved(false);
    setSavingSettings(true);
    try {
      await onSave({
        name: groupNameInput,
        default_distance_km: parseFloat(defaultDistInput) || 0,
        default_mileage_kmpl: parseFloat(defaultMileageInput) || 0,
        default_petrol_price: parseFloat(defaultPriceInput) || 0,
      });
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2500);
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Failed to save group settings."
      );
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <form
      onSubmit={handleSaveSettings}
      className="p-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col gap-3 shadow-md"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--accent-amber)] flex items-center gap-1.5">
          <Settings className="w-3.5 h-3.5" />
          Group Settings & Default Fuel Inputs
        </h2>
        {!canEditSettings && (
          <span className="text-[10px] font-heading text-[var(--text-dim)]">
            Read-only (Owner/Admin only)
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1 sm:col-span-2">
          <label className="text-[10px] font-heading uppercase text-[var(--text-dim)]">
            Group Name
          </label>
          <input
            type="text"
            disabled={!canEditSettings}
            title={
              !canEditSettings
                ? "Only group owner or admin can edit group settings"
                : undefined
            }
            value={groupNameInput}
            onChange={(e) => setGroupNameInput(e.target.value)}
            className="px-3 py-2 text-sm rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent-amber)] disabled:opacity-60"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-heading uppercase text-[var(--text-dim)]">
            Default Distance (km)
          </label>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            disabled={!canEditSettings}
            title={
              !canEditSettings
                ? "Only group owner or admin can edit group settings"
                : undefined
            }
            placeholder="0"
            value={defaultDistInput}
            onChange={(e) => setDefaultDistInput(e.target.value)}
            className="px-3 py-2 text-sm font-num font-bold rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent-amber)] disabled:opacity-60"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-heading uppercase text-[var(--text-dim)]">
            Default Mileage (km/L)
          </label>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            disabled={!canEditSettings}
            title={
              !canEditSettings
                ? "Only group owner or admin can edit group settings"
                : undefined
            }
            placeholder="0"
            value={defaultMileageInput}
            onChange={(e) => setDefaultMileageInput(e.target.value)}
            className="px-3 py-2 text-sm font-num font-bold rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent-amber)] disabled:opacity-60"
          />
        </div>

        <div className="flex flex-col gap-1 sm:col-span-2">
          <label className="text-[10px] font-heading uppercase text-[var(--text-dim)]">
            Default Petrol Price (₹ / L)
          </label>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            disabled={!canEditSettings}
            title={
              !canEditSettings
                ? "Only group owner or admin can edit group settings"
                : undefined
            }
            placeholder="0"
            value={defaultPriceInput}
            onChange={(e) => setDefaultPriceInput(e.target.value)}
            className="px-3 py-2 text-sm font-num font-bold rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent-amber)] disabled:opacity-60"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-[var(--text-dim)]">
          Prefills Today&apos;s fuel inputs when a day has no saved values yet.
        </span>

        <button
          type="submit"
          disabled={!canEditSettings || savingSettings}
          title={
            !canEditSettings
              ? "Only group owner or admin can edit group settings"
              : undefined
          }
          className="px-3.5 py-2 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-black text-xs font-heading font-bold flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed shrink-0 transition-colors"
        >
          {settingsSaved ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Saved</span>
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5" />
              <span>{savingSettings ? "Saving..." : "Save Settings"}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
