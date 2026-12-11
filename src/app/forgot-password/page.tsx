"use client";

import { useState } from "react";
import Link from "next/link";
import { Gauge, Mail, ArrowLeft, ArrowRight, AlertCircle, CheckCircle2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const configured = isSupabaseConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const supabase = createClient();
    if (!supabase) {
      setError("Supabase environment variables are not configured.");
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    setLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        trimmedEmail,
        {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        }
      );

      if (resetError) {
        setError(resetError.message);
        return;
      }

      setSent(true);
    } catch {
      setError("Unable to send reset email. Please try again.");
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
              Reset Password
            </h1>
            <p className="text-xs text-[var(--text-dim)] mt-0.5">
              We&apos;ll send a password recovery link to your email.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md p-5 sm:p-6 shadow-2xl flex flex-col gap-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] text-xs text-[var(--text-main)] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-[var(--accent-red)] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {sent ? (
            <div className="flex flex-col gap-4">
              <div
                role="status"
                className="p-3.5 rounded-xl border border-[var(--accent-teal)]/50 bg-[var(--accent-teal-soft)] text-xs text-[var(--text-main)] flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-[var(--accent-teal)] shrink-0 mt-0.5" />
                <span>
                  If an account exists for <strong>{email.trim()}</strong>, a password reset link has been sent. Open the link on this device to choose a new password.
                </span>
              </div>

              <Link
                href="/login"
                className="w-full py-2.5 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] hover:border-[var(--accent-amber)] text-xs font-heading font-semibold text-[var(--text-main)] flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Log in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="reset-email"
                  className="text-[11px] font-heading uppercase tracking-wider text-[var(--text-dim)]"
                >
                  Email
                </label>
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] focus-within:border-[var(--accent-amber)] transition-colors">
                  <Mail className="w-4 h-4 text-[var(--text-dim)] shrink-0" />
                  <input
                    id="reset-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-transparent text-sm text-[var(--text-main)] placeholder:text-[var(--text-dim)]/50 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !configured}
                className="mt-1 w-full py-2.5 px-4 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-black font-heading font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <span>{loading ? "Sending link..." : "Send reset link"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <Link
                href="/login"
                className="mt-1 text-center text-xs font-heading text-[var(--text-dim)] hover:text-[var(--text-main)] flex items-center justify-center gap-1.5 py-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Log in
              </Link>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
