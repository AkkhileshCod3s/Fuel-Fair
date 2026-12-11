"use client";

import { useEffect, useState, useCallback } from "react";
import { Navigation } from "../../components/Navigation";
import { useGroup } from "../../components/GroupProvider";
import {
  fetchMembers,
  addMember,
  updateMember,
  setMemberActiveStatus,
  claimMember,
  subscribeToRealtimeUpdates,
} from "../../lib/store";
import { canManageGroupMembers, canClaimMember } from "../../lib/authUtils";
import { Member } from "../../lib/types";
import {
  Users,
  UserPlus,
  UserCheck,
  Car,
  Check,
  Copy,
  KeyRound,
  Edit2,
  Trash2,
  RotateCcw,
  AlertTriangle,
  AlertCircle,
} from "lucide-react";

export default function MembersPage() {
  const { user, activeGroup, activeGroupId, loading: groupLoading } = useGroup();
  const [members, setMembers] = useState<Member[]>([]);
  const [newName, setNewName] = useState<string>("");
  const [newIsOwner, setNewIsOwner] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const canManage = canManageGroupMembers(activeGroup?.role);
  const isGroupOwner = activeGroup?.role === "owner";

  const loadData = useCallback(async (groupId: string) => {
    try {
      const list = await fetchMembers(groupId);
      setMembers(list);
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

    const unsubscribe = subscribeToRealtimeUpdates(activeGroupId, () => {
      void loadData(activeGroupId);
    });

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [activeGroupId, loadData]);

  const handleCopyInviteCode = async () => {
    if (!activeGroup?.invite_code) return;
    try {
      await navigator.clipboard.writeText(activeGroup.invite_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || processing || !activeGroupId || !canManage) return;

    setError(null);
    setProcessing(true);
    try {
      await addMember(activeGroupId, trimmed, newIsOwner);
      setNewName("");
      setNewIsOwner(false);
      await loadData(activeGroupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add member.");
    } finally {
      setProcessing(false);
    }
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

  const handleToggleActive = async (id: string, currentActive: boolean) => {
    if (!activeGroupId || !canManage) return;
    setError(null);
    setProcessing(true);
    try {
      await setMemberActiveStatus(activeGroupId, id, !currentActive);
      await loadData(activeGroupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update member status.");
    } finally {
      setProcessing(false);
    }
  };

  const handleClaimMember = async (memberId: string) => {
    if (!activeGroupId || !user || processing) return;
    setError(null);
    setProcessing(true);
    try {
      await claimMember(activeGroupId, memberId, user.id);
      await loadData(activeGroupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to link member.");
    } finally {
      setProcessing(false);
    }
  };

  const activeMembers = members.filter((m) => m.is_active);
  const inactiveMembers = members.filter((m) => !m.is_active);
  const alreadyClaimedByUser = Boolean(
    user && members.some((m) => m.user_id === user.id)
  );

  return (
    <div className="min-h-screen flex flex-col bg-transparent">
      <Navigation />

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-5 pb-28 md:pb-12 flex flex-col gap-5">
        <div className="flex items-center justify-between p-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 backdrop-blur-md shadow-xl">
          <div>
            <span className="text-xs font-heading uppercase tracking-widest text-[var(--accent-amber)] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Carpool Roster
            </span>
            <h1 className="text-lg font-heading font-bold text-[var(--text-main)] mt-0.5">
              Manage Members
            </h1>
          </div>
          <div className="text-right">
            <span className="text-[11px] font-heading uppercase text-[var(--text-dim)]">Active</span>
            <p className="font-num text-sm font-bold text-[var(--accent-teal)]">
              {activeMembers.length} Members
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

        {isGroupOwner && activeGroup?.invite_code && activeGroup.invite_code !== "LOCAL" && (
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

        {canManage ? (
          <form
            onSubmit={handleAddMember}
            className="p-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col gap-3 shadow-md"
          >
            <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--accent-amber)] flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              Add New Member
            </h2>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Enter member name (e.g. Maya)"
                className="flex-1 px-3 py-2 text-sm rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-main)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent-amber)]"
              />

              <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-xs text-[var(--text-dim)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newIsOwner}
                  onChange={(e) => setNewIsOwner(e.target.checked)}
                  className="rounded accent-[var(--accent-amber)] w-4 h-4 cursor-pointer"
                />
                <span>Set as Car Owner</span>
              </label>

              <button
                type="submit"
                disabled={!newName.trim() || processing || !activeGroupId}
                className="px-4 py-2 text-xs font-heading font-semibold bg-[var(--accent-amber)] text-black rounded-xl hover:bg-[var(--accent-amber-hover)] disabled:opacity-50 transition-colors"
              >
                Add Member
              </button>
            </div>
          </form>
        ) : (
          <div className="p-3.5 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)]/80 text-xs text-[var(--text-dim)]">
            Only the group owner or admin can add, edit, or archive members. If your name is listed below without an account link, click <strong className="text-[var(--text-main)]">This is me</strong> to claim it.
          </div>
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
            <div className="p-6 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-dim)]">
              No active members in group.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {activeMembers.map((member) => {
                const isEditing = editingId === member.id;
                const isLinkedToMe = Boolean(user && member.user_id === user.id);
                const showClaimButton = canClaimMember(
                  member,
                  user?.id,
                  alreadyClaimedByUser
                );

                return (
                  <div
                    key={member.id}
                    className="p-3.5 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
                  >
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
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-heading font-semibold text-sm text-[var(--text-main)] truncate">
                              {member.name}
                            </span>
                            {member.is_car_owner && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border border-[var(--accent-amber)]/30 flex items-center gap-1">
                                <Car className="w-2.5 h-2.5" /> Owner
                              </span>
                            )}
                            {isLinkedToMe && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[var(--accent-teal-soft)] text-[var(--accent-teal)] border border-[var(--accent-teal)]/30">
                                You
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[var(--text-dim)]">
                            {member.is_car_owner
                              ? "Fuel payee • included in daily cost split"
                              : "Carpool passenger"}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-[var(--border-dim)] justify-end flex-wrap">
                      {showClaimButton && (
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => handleClaimMember(member.id)}
                          className="px-2.5 py-1 text-xs font-heading font-medium rounded-xl border border-[var(--accent-teal)]/50 bg-[var(--accent-teal-soft)] text-[var(--accent-teal)] hover:bg-[var(--accent-teal)] hover:text-black transition-colors flex items-center gap-1"
                        >
                          <UserCheck className="w-3 h-3" />
                          This is me
                        </button>
                      )}

                      {canManage && !member.is_car_owner && (
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => handleSetOwner(member.id)}
                          className="px-2.5 py-1 text-xs font-heading font-medium rounded-xl border border-[var(--border-dim)] hover:border-[var(--accent-amber)] hover:text-[var(--accent-amber)] text-[var(--text-dim)] transition-colors"
                        >
                          Set as Owner
                        </button>
                      )}

                      {canManage && !isEditing && (
                        <button
                          type="button"
                          onClick={() => handleStartEdit(member)}
                          className="p-1.5 rounded-xl border border-[var(--border-dim)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition-colors"
                          aria-label="Edit name"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {canManage && (
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => handleToggleActive(member.id, true)}
                          className="p-1.5 rounded-xl border border-[var(--border-dim)] hover:border-[var(--accent-red)] text-[var(--text-dim)] hover:text-[var(--accent-red)] transition-colors"
                          aria-label="Remove member"
                          title="Remove from active carpool (preserves past history)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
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
      </main>
    </div>
  );
}
