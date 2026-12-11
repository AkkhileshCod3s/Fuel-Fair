"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Gauge,
  PlusCircle,
  KeyRound,
  ArrowRight,
  ArrowLeft,
  LogOut,
  AlertCircle,
} from "lucide-react";
import { useGroup } from "@/components/GroupProvider";
import { normalizeInviteCode } from "@/lib/authUtils";

function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const addMode = searchParams.get("add") === "1";

  const { user, groups, loading, createGroup, joinGroupByCode, signOut } =
    useGroup();

  const [groupName, setGroupName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user && groups.length > 0 && !addMode) {
      router.replace("/");
    }
  }, [loading, user, groups.length, addMode, router]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = groupName.trim();
    if (!trimmed) {
      setError("Please enter a group name.");
      return;
    }

    setCreating(true);
    try {
      await createGroup(trimmed);
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create group."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalized = normalizeInviteCode(inviteCode);
    if (!normalized) {
      setError("Please enter an invite code.");
      return;
    }

    setJoining(true);
    try {
      await joinGroupByCode(normalized);
      router.push("/members");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Invalid invite code."
      );
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs text-[var(--text-dim)]">
        Loading your groups...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-lg flex flex-col gap-5">
        <div className="flex items-center justify-between">
          {groups.length > 0 ? (
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-heading font-medium text-[var(--text-dim)] hover:text-[var(--text-main)] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to dashboard
            </Link>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-surface)] text-xs font-heading font-medium text-[var(--text-dim)] hover:text-[var(--accent-red)] hover:border-[var(--accent-red)]/50 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>

        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--accent-amber)] shadow-lg">
            <Gauge className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold tracking-tight text-[var(--text-main)]">
              {groups.length > 0 ? "Add Another Carpool Group" : "Welcome to FuelFair"}
            </h1>
            <p className="text-xs text-[var(--text-dim)] mt-0.5 max-w-sm">
              Create a new carpool group or join an existing one with an invite code.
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

        <div className="grid grid-cols-1 gap-4">
          <form
            onSubmit={handleCreate}
            className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md p-5 shadow-xl flex flex-col gap-3"
          >
            <div className="flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-[var(--accent-amber)]" />
              <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--accent-amber)] font-bold">
                Create a group
              </h2>
            </div>
            <p className="text-xs text-[var(--text-dim)]">
              Start a fresh carpool logbook. You&apos;ll be added as the group owner and can share an invite code with passengers.
            </p>

            <div className="flex flex-col sm:flex-row gap-2 mt-1">
              <input
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g. Morning Office Carpool"
                className="flex-1 px-3 py-2.5 text-sm rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-main)] placeholder:text-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--accent-amber)]"
              />
              <button
                type="submit"
                disabled={creating || joining || !groupName.trim()}
                className="px-4 py-2.5 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-black font-heading font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
              >
                <span>{creating ? "Creating..." : "Create Group"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          <form
            onSubmit={handleJoin}
            className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md p-5 shadow-xl flex flex-col gap-3"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[var(--accent-teal)]" />
              <h2 className="text-xs font-heading uppercase tracking-widest text-[var(--accent-teal)] font-bold">
                Join with invite code
              </h2>
            </div>
            <p className="text-xs text-[var(--text-dim)]">
              Enter the 8-character invite code shared by your carpool group owner, then claim your name on the Members page.
            </p>

            <div className="flex flex-col sm:flex-row gap-2 mt-1">
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="e.g. ABCD1234"
                className="flex-1 px-3 py-2.5 text-sm font-num tracking-widest uppercase rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] text-[var(--text-main)] placeholder:text-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--accent-teal)]"
              />
              <button
                type="submit"
                disabled={creating || joining || !inviteCode.trim()}
                className="px-4 py-2.5 rounded-xl border border-[var(--accent-teal)] bg-[var(--accent-teal-soft)] hover:bg-[var(--accent-teal)] hover:text-black text-[var(--accent-teal)] font-heading font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
              >
                <span>{joining ? "Joining..." : "Join Group"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-xs text-[var(--text-dim)]">
          Loading onboarding...
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
