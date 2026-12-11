"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gauge, Lock, Eye, EyeOff, ArrowRight, AlertCircle, CheckCircle2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { validatePassword, MIN_PASSWORD_LENGTH } from "@/lib/authUtils";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [checkingSession, setCheckingSession] = useState(() => isSupabaseConfigured());
  const [hasSession, setHasSession] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      return;
    }

    supabase.auth.getUser().then(({ data }) => {
      setHasSession(Boolean(data.user));
      setCheckingSession(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session?.user) {
        setHasSession(true);
        setCheckingSession(false);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const supabase = createClient();
    if (!supabase) {
      setError("Supabase environment variables are not configured.");
      return;
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }

      setSuccess(true);
      setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 1200);
    } catch {
      setError("Unable to update password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md flex flex-col gap-5">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--accent-amber)] shadow-lg">
            <Gauge className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold tracking-tight text-[var(--text-main)]">
              Choose New Password
            </h1>
            <p className="text-xs text-[var(--text-dim)] mt-0.5">
              Set a new password for your FuelFair account.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md p-5 sm:p-6 shadow-2xl flex flex-col gap-4">
          {!isSupabaseConfigured() ? (
            <div className="p-3 rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--accent-amber-soft)] text-xs text-[var(--accent-amber)]">
              Supabase environment variables are not configured.
            </div>
          ) : checkingSession ? (
            <div className="py-4 text-center text-xs text-[var(--text-dim)]">
              Verifying recovery session...
            </div>
          ) : !hasSession ? (
            <div className="flex flex-col gap-3">
              <div className="p-3 rounded-xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] text-xs text-[var(--text-main)] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[var(--accent-red)] shrink-0 mt-0.5" />
                <span>
                  Your password recovery link is missing or expired. Request a new reset link to continue.
                </span>
              </div>
              <Link
                href="/forgot-password"
                className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-black font-heading font-bold text-xs text-center transition-colors"
              >
                Request new reset link
              </Link>
            </div>
          ) : success ? (
            <div
              role="status"
              className="p-3.5 rounded-xl border border-[var(--accent-teal)]/50 bg-[var(--accent-teal-soft)] text-xs text-[var(--text-main)] flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-[var(--accent-teal)] shrink-0 mt-0.5" />
              <span>Password updated! Redirecting you to FuelFair...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] text-xs text-[var(--text-main)] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-[var(--accent-red)] shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="new-password"
                  className="text-[11px] font-heading uppercase tracking-wider text-[var(--text-dim)]"
                >
                  New Password
                </label>
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] focus-within:border-[var(--accent-amber)] transition-colors">
                  <Lock className="w-4 h-4 text-[var(--text-dim)] shrink-0" />
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                    className="w-full bg-transparent text-sm text-[var(--text-main)] placeholder:text-[var(--text-dim)]/50 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="text-[var(--text-dim)] hover:text-[var(--text-main)] p-0.5"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="confirm-password"
                  className="text-[11px] font-heading uppercase tracking-wider text-[var(--text-dim)]"
                >
                  Confirm Password
                </label>
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] focus-within:border-[var(--accent-amber)] transition-colors">
                  <Lock className="w-4 h-4 text-[var(--text-dim)] shrink-0" />
                  <input
                    id="confirm-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat your new password"
                    className="w-full bg-transparent text-sm text-[var(--text-main)] placeholder:text-[var(--text-dim)]/50 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-1 w-full py-2.5 px-4 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-black font-heading font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <span>{loading ? "Updating password..." : "Update password"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
