"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Gauge, Mail, Lock, User, Eye, EyeOff, ArrowRight, AlertCircle, CheckCircle2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { validatePassword, MIN_PASSWORD_LENGTH } from "@/lib/authUtils";

type AuthMode = "login" | "signup";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackError = searchParams.get("error");

  const [mode, setMode] = useState<AuthMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(callbackError);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  const handleModeSwitch = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setInfoMessage(null);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfoMessage(null);
    const supabase = createClient();
    if (!supabase) {
      setError("Supabase environment variables are not configured.");
      return;
    }

    setGoogleLoading(true);
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (oauthError) {
        setError(oauthError.message);
        setGoogleLoading(false);
      }
    } catch {
      setError("Unable to start Google sign-in. Please try again.");
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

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

    const passwordError = validatePassword(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        router.push("/");
        router.refresh();
      } else {
        const trimmedName = fullName.trim();
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: trimmedName ? { full_name: trimmedName } : undefined,
          },
        });

        if (signUpError) {
          setError(signUpError.message);
          return;
        }

        if (data.session) {
          router.push("/");
          router.refresh();
        } else {
          setInfoMessage(
            "Account created! Check your email inbox and click the confirmation link to continue."
          );
          setPassword("");
        }
      }
    } catch {
      setError("Something went wrong. Please try again.");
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
            <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[var(--text-main)]">
              FUEL FAIR
            </h1>
            <p className="text-xs font-num uppercase tracking-widest text-[var(--text-dim)] mt-0.5">
              Carpool Fuel Splitter
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md p-5 sm:p-6 shadow-2xl flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)]">
            <button
              type="button"
              onClick={() => handleModeSwitch("login")}
              className={`py-2 rounded-lg text-xs font-heading font-semibold transition-colors ${
                mode === "login"
                  ? "bg-[var(--bg-surface-elevated)] text-[var(--text-main)] border border-[var(--border-strong)] shadow-sm"
                  : "text-[var(--text-dim)] hover:text-[var(--text-main)]"
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch("signup")}
              className={`py-2 rounded-lg text-xs font-heading font-semibold transition-colors ${
                mode === "signup"
                  ? "bg-[var(--bg-surface-elevated)] text-[var(--text-main)] border border-[var(--border-strong)] shadow-sm"
                  : "text-[var(--text-dim)] hover:text-[var(--text-main)]"
              }`}
            >
              Sign up
            </button>
          </div>

          {!configured && (
            <div className="p-3 rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--accent-amber-soft)] text-xs text-[var(--accent-amber)] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] text-xs text-[var(--text-main)] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-[var(--accent-red)] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="p-3 rounded-xl border border-[var(--accent-teal)]/50 bg-[var(--accent-teal-soft)] text-xs text-[var(--text-main)] flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-[var(--accent-teal)] shrink-0 mt-0.5" />
              <span>{infoMessage}</span>
            </div>
          )}

          <button
            type="button"
            disabled={loading || googleLoading || !configured}
            onClick={handleGoogleSignIn}
            className="w-full py-2.5 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-app)] hover:border-[var(--accent-amber)] text-sm font-heading font-semibold text-[var(--text-main)] flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 5.04c1.64 0 3.12.56 4.28 1.66l3.2-3.2C17.54 1.69 15.01.72 12 .72 7.31.72 3.26 3.41 1.29 7.34l3.73 2.89C5.9 7.26 8.7 5.04 12 5.04z"
              />
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.95 3.71-8.7z"
              />
              <path
                fill="#FBBC05"
                d="M5.02 14.23c-.23-.7-.36-1.45-.36-2.23s.13-1.53.36-2.23L1.29 6.88C.47 8.43 0 10.16 0 12s.47 3.57 1.29 5.12l3.73-2.89z"
              />
              <path
                fill="#34A853"
                d="M12 23.28c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.3 0-6.1-2.22-6.98-5.19l-3.73 2.89C3.26 20.59 7.31 23.28 12 23.28z"
              />
            </svg>
            <span>{googleLoading ? "Redirecting to Google..." : "Continue with Google"}</span>
          </button>

          <div className="flex items-center gap-3 text-[11px] font-heading uppercase tracking-wider text-[var(--text-dim)]">
            <div className="flex-1 h-px bg-[var(--border-dim)]" />
            <span>or with email</span>
            <div className="flex-1 h-px bg-[var(--border-dim)]" />
          </div>

          <form onSubmit={handleEmailSubmit} className="flex flex-col gap-3">
            {mode === "signup" && (
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="full-name"
                  className="text-[11px] font-heading uppercase tracking-wider text-[var(--text-dim)]"
                >
                  Full Name
                </label>
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] focus-within:border-[var(--accent-amber)] transition-colors">
                  <User className="w-4 h-4 text-[var(--text-dim)] shrink-0" />
                  <input
                    id="full-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rohan Sharma"
                    className="w-full bg-transparent text-sm text-[var(--text-main)] placeholder:text-[var(--text-dim)]/50 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label
                htmlFor="email"
                className="text-[11px] font-heading uppercase tracking-wider text-[var(--text-dim)]"
              >
                Email
              </label>
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] focus-within:border-[var(--accent-amber)] transition-colors">
                <Mail className="w-4 h-4 text-[var(--text-dim)] shrink-0" />
                <input
                  id="email"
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

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="text-[11px] font-heading uppercase tracking-wider text-[var(--text-dim)]"
                >
                  Password
                </label>
                {mode === "login" && (
                  <Link
                    href="/forgot-password"
                    className="text-[11px] font-heading font-medium text-[var(--accent-amber)] hover:underline"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border-dim)] bg-[var(--bg-app)] focus-within:border-[var(--accent-amber)] transition-colors">
                <Lock className="w-4 h-4 text-[var(--text-dim)] shrink-0" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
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

            <button
              type="submit"
              disabled={loading || googleLoading || !configured}
              className="mt-1 w-full py-2.5 px-4 rounded-xl bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-hover)] text-black font-heading font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <span>
                {loading
                  ? mode === "login"
                    ? "Signing in..."
                    : "Creating account..."
                  : mode === "login"
                  ? "Log in"
                  : "Create account"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-xs text-[var(--text-dim)]">
          Loading sign-in...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
