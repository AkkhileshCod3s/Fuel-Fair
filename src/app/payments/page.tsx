"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigation } from "../../components/Navigation";
import { useGroup } from "../../components/GroupProvider";
import {
  fetchMembers,
  fetchAllAttendance,
  fetchPayments,
  createPayment,
  confirmPayment,
  deletePayment,
  subscribeToRealtimeUpdates,
} from "../../lib/store";
import { calculateBalances, type BalancePeriodFilter } from "../../lib/balances";
import { canConfirmPayments } from "../../lib/authUtils";
import {
  getTodayInIST,
  getMondayOfWeek,
  getWeekDays,
  formatDateDisplay,
} from "../../lib/dateUtils";
import type { DailyAttendance, Member, Payment } from "../../lib/types";
import {
  Wallet,
  ArrowRight,
  Check,
  X,
  Plus,
  Trash2,
  Clock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

type PeriodMode = "all" | "week" | "month";

export default function PaymentsPage() {
  const { user, activeGroup, activeGroupId, loading: groupLoading } = useGroup();
  const todayIST = getTodayInIST();

  const [members, setMembers] = useState<Member[]>([]);
  const [attendances, setAttendances] = useState<DailyAttendance[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [period, setPeriod] = useState<PeriodMode>("all");

  // Payment form state
  const [showForm, setShowForm] = useState(false);
  const [formFromMemberId, setFormFromMemberId] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formPaidOn, setFormPaidOn] = useState(todayIST);
  const [formNote, setFormNote] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isAdmin = canConfirmPayments(activeGroup?.role);

  const loadData = useCallback(async (groupId: string) => {
    try {
      const [membersList, attList, paymentList] = await Promise.all([
        fetchMembers(groupId),
        fetchAllAttendance(groupId),
        fetchPayments(groupId),
      ]);
      setMembers(membersList);
      setAttendances(attList);
      setPayments(paymentList);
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

  const periodFilter = useMemo<BalancePeriodFilter | undefined>(() => {
    if (period === "week") {
      const monday = getMondayOfWeek(todayIST);
      const days = getWeekDays(monday);
      return { startDate: days[0], endDate: days[days.length - 1] };
    }
    if (period === "month") {
      const [y, m] = todayIST.split("-");
      return { startDate: `${y}-${m}-01`, endDate: `${y}-${m}-31` };
    }
    return undefined;
  }, [period, todayIST]);

  const balances = useMemo(
    () => calculateBalances(members, attendances, payments, periodFilter),
    [members, attendances, payments, periodFilter]
  );

  const memberById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const myMember = useMemo(
    () =>
      user ? members.find((m) => m.user_id === user.id && m.is_active) ?? null : null,
    [members, user]
  );

  const riders = useMemo(
    () => members.filter((m) => m.is_active && !m.is_car_owner),
    [members]
  );

  const carOwner = balances.carOwner;
  const canOpenRiderPayment = Boolean(
    myMember && !myMember.is_car_owner && carOwner
  );

  const openMarkAsPaid = (targetMemberId?: string, suggestedAmount?: number) => {
    const defaultFromId =
      targetMemberId || myMember?.id || riders[0]?.id || "";
    const matchingBal = balances.memberBalances.find(
      (b) => b.member.id === defaultFromId
    );
    const amountVal =
      suggestedAmount !== undefined
        ? suggestedAmount
        : matchingBal && matchingBal.balance > 0
        ? matchingBal.balance
        : 0;

    setFormFromMemberId(defaultFromId);
    setFormAmount(amountVal > 0 ? String(amountVal) : "");
    setFormPaidOn(todayIST);
    setFormNote("");
    setError(null);
    setShowForm(true);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId || !carOwner || processing) return;

    const amountNum = parseFloat(formAmount);
    if (!amountNum || amountNum <= 0) {
      setError("Enter a valid payment amount greater than ₹0.");
      return;
    }

    const fromId = isAdmin ? formFromMemberId : myMember?.id;
    if (!fromId) {
      setError("Select a paying member.");
      return;
    }

    setError(null);
    setProcessing(true);
    try {
      await createPayment(activeGroupId, {
        from_member_id: fromId,
        to_member_id: carOwner.id,
        amount: amountNum,
        note: formNote,
        paid_on: formPaidOn || todayIST,
        status: isAdmin ? "confirmed" : "pending",
        created_by: user?.id ?? null,
      });
      setShowForm(false);
      await loadData(activeGroupId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit payment."
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirm = async (paymentId: string) => {
    if (!activeGroupId || !isAdmin || processing) return;
    setError(null);
    setProcessing(true);
    try {
      await confirmPayment(activeGroupId, paymentId, user?.id ?? null);
      await loadData(activeGroupId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to confirm payment."
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!activeGroupId || !isAdmin || processing) return;
    setError(null);
    setProcessing(true);
    try {
      await deletePayment(activeGroupId, paymentId);
      setConfirmDeleteId(null);
      await loadData(activeGroupId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove payment."
      );
    } finally {
      setProcessing(false);
    }
  };

  const pendingPayments = payments.filter((p) => p.status === "pending");
  const confirmedPayments = payments.filter((p) => p.status === "confirmed");

  return (
    <div className="min-h-screen flex flex-col bg-transparent">
      <Navigation />

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-5 pb-mobile-nav flex flex-col gap-5">
        <div className="p-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 backdrop-blur-md shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] flex items-center justify-center text-[var(--accent-amber)] shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-heading uppercase tracking-widest text-[var(--accent-amber)] block">
                Ledger & Settlements
              </span>
              <h1 className="text-base font-heading font-bold text-[var(--text-main)]">
                Payments & Balances
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] self-start sm:self-auto">
            {(
              [
                { id: "all", label: "All Time" },
                { id: "week", label: "This Week" },
                { id: "month", label: "This Month" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-heading font-semibold transition-colors ${
                  period === opt.id
                    ? "bg-[var(--bg-surface-elevated)] text-[var(--text-main)] border border-[var(--border-strong)]"
                    : "text-[var(--text-dim)] hover:text-[var(--text-main)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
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

        {loading || groupLoading || !activeGroupId ? (
          <div className="p-8 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-dim)]">
            Loading balances and payments...
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-lg flex flex-col gap-3">
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-[var(--border-dim)] pb-2.5">
                <div>
                  <span className="text-[10px] font-heading uppercase tracking-widest text-[var(--accent-amber)] block">
                    Settlement Summary
                  </span>
                  <p className="font-num text-2xl font-extrabold text-[var(--text-main)]">
                    ₹{balances.totalOutstanding.toFixed(2)}{" "}
                    <span className="text-xs font-heading font-normal text-[var(--text-dim)]">
                      outstanding
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {canOpenRiderPayment && !isAdmin && (
                    <button
                      type="button"
                      onClick={() => openMarkAsPaid()}
                      className="px-3.5 py-2 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-black text-xs font-heading font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Mark as paid
                    </button>
                  )}
                  {isAdmin && carOwner && riders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openMarkAsPaid()}
                      className="px-3.5 py-2 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-black text-xs font-heading font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Record payment
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)]">
                  <span className="text-[10px] font-heading uppercase text-[var(--text-dim)] block">
                    Total Owed
                  </span>
                  <span className="font-num text-sm font-bold text-[var(--text-main)]">
                    ₹{balances.totalOwedAll.toFixed(2)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)]">
                  <span className="text-[10px] font-heading uppercase text-[var(--text-dim)] block">
                    Confirmed
                  </span>
                  <span className="font-num text-sm font-bold text-[var(--accent-teal)]">
                    ₹{balances.totalConfirmedPaid.toFixed(2)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)]">
                  <span className="text-[10px] font-heading uppercase text-[var(--text-dim)] block">
                    Pending
                  </span>
                  <span className="font-num text-sm font-bold text-[var(--accent-amber)]">
                    ₹{balances.totalPending.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 pt-1">
                <span className="text-[10px] font-heading uppercase tracking-wider text-[var(--text-dim)]">
                  Who Owes Whom
                </span>
                {balances.transfers.length === 0 ? (
                  <p className="text-xs text-[var(--accent-teal)] font-heading font-medium py-1">
                    All balances are settled for this period.
                  </p>
                ) : (
                  balances.transfers.map((t) => (
                    <div
                      key={`${t.fromMember.id}-${t.toMember.id}`}
                      className="p-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-heading font-semibold text-[var(--text-main)] truncate">
                          {t.fromMember.name}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-amber)] shrink-0" />
                        <span className="font-heading font-semibold text-[var(--text-main)] truncate">
                          {t.toMember.name}
                        </span>
                      </div>
                      <span className="font-num font-extrabold text-sm text-[var(--accent-amber)] shrink-0">
                        ₹{t.amount.toFixed(2)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {showForm && carOwner && (
              <form
                onSubmit={handleSubmitPayment}
                className="rounded-2xl border border-[var(--accent-amber)]/50 bg-[var(--bg-surface)] p-4 shadow-xl flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--accent-amber)] font-bold">
                    {isAdmin ? "Record Confirmed Payment" : "Mark as Paid"}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="p-1 text-[var(--text-dim)] hover:text-[var(--text-main)]"
                    aria-label="Close payment form"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {isAdmin && (
                    <div className="flex flex-col gap-1 sm:col-span-2">
                      <label className="text-[10px] font-heading uppercase text-[var(--text-dim)]">
                        Paid By (Rider)
                      </label>
                      <select
                        value={formFromMemberId}
                        onChange={(e) => setFormFromMemberId(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent-amber)]"
                      >
                        {riders.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-heading uppercase text-[var(--text-dim)]">
                      Amount (₹) to {carOwner.name}
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0.01"
                      step="0.01"
                      required
                      value={formAmount}
                      onChange={(e) => setFormAmount(e.target.value)}
                      placeholder="0.00"
                      className="px-3 py-2 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] font-num text-sm font-bold text-[var(--text-main)] focus:outline-none focus:border-[var(--accent-amber)]"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-heading uppercase text-[var(--text-dim)]">
                      Paid Date
                    </label>
                    <input
                      type="date"
                      required
                      value={formPaidOn}
                      onChange={(e) => setFormPaidOn(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] font-num text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent-amber)]"
                    />
                  </div>

                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label className="text-[10px] font-heading uppercase text-[var(--text-dim)]">
                      Note (optional)
                    </label>
                    <input
                      type="text"
                      value={formNote}
                      onChange={(e) => setFormNote(e.target.value)}
                      placeholder="e.g. GPay / UPI / Cash"
                      className="px-3 py-2 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-xs text-[var(--text-main)] placeholder:text-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--accent-amber)]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="px-3 py-2 rounded-xl border border-[var(--border-dim)] text-xs font-heading text-[var(--text-dim)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={processing}
                    className="px-4 py-2 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-black text-xs font-heading font-bold disabled:opacity-50"
                  >
                    {processing
                      ? "Saving..."
                      : isAdmin
                      ? "Save Confirmed Payment"
                      : "Submit for Confirmation"}
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-col gap-2">
              <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--text-dim)] px-1">
                Per-Member Balances
              </h2>
              {balances.memberBalances.map((item) => {
                const isMe = Boolean(user && item.member.user_id === user.id);
                return (
                  <div
                    key={item.member.id}
                    className="p-3.5 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-heading font-semibold text-sm text-[var(--text-main)] truncate">
                          {item.member.name}
                        </span>
                        {item.member.is_car_owner && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]">
                            Owner
                          </span>
                        )}
                        {isMe && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-[var(--accent-teal-soft)] text-[var(--accent-teal)]">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-num text-[var(--text-dim)] mt-0.5">
                        {item.member.is_car_owner
                          ? `Received ₹${item.confirmedReceived.toFixed(2)} • Own fuel share ₹${item.fuelShare.toFixed(2)}`
                          : `Owed ₹${item.totalOwed.toFixed(2)} • Paid ₹${item.confirmedPaid.toFixed(2)}${
                              item.pendingPaid > 0
                                ? ` • Pending ₹${item.pendingPaid.toFixed(2)}`
                                : ""
                            }`}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                      {!item.member.is_car_owner && (
                        <span
                          className={`font-num text-sm font-extrabold ${
                            item.balance > 0.005
                              ? "text-[var(--accent-amber)]"
                              : "text-[var(--accent-teal)]"
                          }`}
                        >
                          {item.balance > 0.005
                            ? `Owes ₹${item.balance.toFixed(2)}`
                            : item.balance < -0.005
                            ? `Credit ₹${Math.abs(item.balance).toFixed(2)}`
                            : "Settled"}
                        </span>
                      )}

                      {isMe && !item.member.is_car_owner && carOwner && item.balance > 0.005 && (
                        <button
                          type="button"
                          onClick={() => openMarkAsPaid(item.member.id, item.balance)}
                          className="px-2.5 py-1 rounded-xl border border-[var(--accent-amber)]/50 bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] text-[11px] font-heading font-semibold hover:bg-[var(--accent-amber)] hover:text-black transition-colors"
                        >
                          Mark as paid
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {pendingPayments.length > 0 && (
              <div className="flex flex-col gap-2">
                <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--accent-amber)] px-1 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Pending Confirmation ({pendingPayments.length})
                </h2>

                {pendingPayments.map((p) => {
                  const fromName =
                    memberById.get(p.from_member_id)?.name ?? "Member";
                  const toName =
                    memberById.get(p.to_member_id)?.name ?? "Owner";

                  return (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-2xl border border-[var(--accent-amber)]/40 bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-heading font-semibold text-[var(--text-main)]">
                          <span>{fromName}</span>
                          <ArrowRight className="w-3 h-3 text-[var(--accent-amber)]" />
                          <span>{toName}</span>
                          <span className="font-num font-extrabold text-sm text-[var(--accent-amber)] ml-1">
                            ₹{Number(p.amount).toFixed(2)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-dim)] mt-0.5">
                          {formatDateDisplay(p.paid_on)}
                          {p.note ? ` • ${p.note}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 justify-end">
                        <button
                          type="button"
                          disabled={!isAdmin || processing}
                          title={
                            isAdmin
                              ? "Confirm payment"
                              : "Only group owner or admin can confirm payments"
                          }
                          onClick={() => handleConfirm(p.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-[var(--accent-teal)] text-white text-xs font-heading font-semibold flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Confirm
                        </button>
                        <button
                          type="button"
                          disabled={!isAdmin || processing}
                          title={
                            isAdmin
                              ? "Reject payment"
                              : "Only group owner or admin can reject payments"
                          }
                          onClick={() => handleDeletePayment(p.id)}
                          className="px-2.5 py-1.5 rounded-xl border border-[var(--accent-red)]/50 text-[var(--accent-red)] hover:bg-[var(--accent-red-soft)] text-xs font-heading font-semibold flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <X className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--text-dim)] px-1 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-teal)]" />
                Confirmed Payments ({confirmedPayments.length})
              </h2>

              {confirmedPayments.length === 0 ? (
                <div className="p-5 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-dim)]">
                  No confirmed payments recorded yet.
                </div>
              ) : (
                confirmedPayments.map((p) => {
                  const fromName =
                    memberById.get(p.from_member_id)?.name ?? "Member";
                  const toName =
                    memberById.get(p.to_member_id)?.name ?? "Owner";

                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl border border-[var(--border-dim)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-heading font-semibold text-[var(--text-main)]">
                          <span>{fromName}</span>
                          <ArrowRight className="w-3 h-3 text-[var(--accent-teal)]" />
                          <span>{toName}</span>
                          <span className="font-num font-bold text-[var(--accent-teal)] ml-1">
                            ₹{Number(p.amount).toFixed(2)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-dim)]">
                          {formatDateDisplay(p.paid_on)}
                          {p.note ? ` • ${p.note}` : ""}
                        </p>
                      </div>

                      {isAdmin && (
                        confirmDeleteId === p.id ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={processing}
                              onClick={() => handleDeletePayment(p.id)}
                              className="px-2 py-1 rounded-lg bg-[var(--accent-red)] text-white text-[11px] font-heading font-semibold"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg border border-[var(--border-dim)] text-[11px] text-[var(--text-dim)]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="p-1.5 rounded-xl border border-[var(--border-dim)] text-[var(--text-dim)] hover:text-[var(--accent-red)] hover:border-[var(--accent-red)] transition-colors shrink-0"
                            aria-label="Delete payment"
                            title="Delete payment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
