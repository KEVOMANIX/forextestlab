"use client";

import { Check, Eye, EyeOff, KeyRound, Loader2, MailCheck, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import {
  isStrongPassword,
  passwordRequirements,
} from "@/lib/auth/password-security";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

type Stage = "request" | "code" | "change" | "complete";
const CODE_LENGTH = 6;

async function post(url: string, body?: unknown): Promise<{ ok: boolean; message?: string; expired?: boolean }> {
  const response = await fetch(url, {
    method: "POST",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (!response) return { ok: false, message: "Network error. Check your connection and try again." };
  const data = (await response.json().catch(() => ({}))) as { message?: string; expired?: boolean };
  return { ok: response.ok, ...data };
}

/** "482913" shows as "482 913" while typing. */
function displayCode(digits: string): string {
  return digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits;
}

export function SecurePasswordForm({ email }: { email: string }) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("request");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<"send" | "verify" | "update" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const requirements = useMemo(() => passwordRequirements(password), [password]);
  const passwordsMatch = confirmation.length > 0 && confirmation === password;

  async function requestCode() {
    setBusy("send");
    setError(null);
    setMessage(null);
    const result = await post("/api/account/password-code");
    setBusy(null);
    if (!result.ok) {
      setError(result.message ?? "We couldn't send the code. Try again.");
      return;
    }
    setCode("");
    setStage("code");
    setMessage(`We sent a 6-digit code to ${email}. It expires in 10 minutes.`);
  }

  async function verifyCode(value = code) {
    if (value.length !== CODE_LENGTH || busy) return;
    setBusy("verify");
    setError(null);
    const result = await post("/api/account/password-code/verify", { code: value });
    setBusy(null);
    if (!result.ok) {
      setError(result.message ?? "That code isn't right.");
      return;
    }
    setMessage(null);
    setStage("change");
  }

  async function updatePassword(event: React.FormEvent) {
    event.preventDefault();
    if (!isStrongPassword(password)) {
      setError("Your new password does not meet all security requirements.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }
    setBusy("update");
    setError(null);
    const result = await post("/api/account/password", { password });
    if (!result.ok) {
      setBusy(null);
      setError(result.message ?? "We couldn't update your password.");
      if (result.expired) {
        setStage("request");
      }
      return;
    }
    const supabase = createBrowserSupabaseClient();
    const signOut = supabase ? await supabase.auth.signOut({ scope: "others" }) : { error: true };
    setBusy(null);
    setStage("complete");
    setMessage(
      signOut.error
        ? "Your password was updated successfully."
        : "Your password was updated and your other sessions were signed out.",
    );
  }

  if (stage === "complete") {
    return (
      <section className="panel p-6 sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-400/10 text-brand-300">
          <ShieldCheck size={23} aria-hidden />
        </span>
        <h2 className="mt-5 text-xl font-bold tracking-tight">Password secured</h2>
        <p role="status" className="mt-2 text-sm leading-6 app-muted">{message}</p>
        <button
          type="button"
          className="btn-primary mt-6"
          onClick={() => {
            router.push("/account");
            router.refresh();
          }}
        >
          Return to account
        </button>
      </section>
    );
  }

  return (
    <section className="panel overflow-hidden">
      <div className="border-b app-border p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-400/10 text-brand-300">
            <KeyRound size={20} aria-hidden />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-300">Account security</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight">Change password</h2>
            <p className="mt-2 text-sm leading-6 app-muted">
              Verify your identity before choosing a new password.
            </p>
          </div>
        </div>
        <ol className="mt-5 flex items-center gap-2 text-[11px] font-semibold" aria-label="Steps">
          {(["Send code", "Confirm code", "New password"] as const).map((label, index) => {
            const current = stage === "request" ? 0 : stage === "code" ? 1 : 2;
            return (
              <li key={label} className={`flex items-center gap-2 ${index <= current ? "text-brand-300" : "app-muted"}`} aria-current={index === current ? "step" : undefined}>
                <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] ${index < current ? "bg-brand-400/20" : index === current ? "border border-brand-400/60" : "border app-border"}`}>
                  {index < current ? <Check size={11} strokeWidth={3} aria-hidden /> : index + 1}
                </span>
                {label}
                {index < 2 && <span className="h-px w-4 bg-[var(--app-border)] sm:w-8" aria-hidden />}
              </li>
            );
          })}
        </ol>
      </div>

      {stage === "request" && (
        <div className="p-6 sm:p-8">
          <div className="rounded-xl border app-border bg-[var(--app-panel-2)]/60 p-4">
            <div className="flex gap-3">
              <MailCheck size={19} className="mt-0.5 shrink-0 text-brand-300" aria-hidden />
              <div>
                <p className="text-sm font-semibold">Email verification</p>
                <p className="mt-1 text-sm leading-6 app-muted">
                  We will send a 6-digit code to {email}. The code confirms this change is really yours.
                </p>
              </div>
            </div>
          </div>
          {error && <Feedback kind="error">{error}</Feedback>}
          <button type="button" className="btn-primary mt-6 w-full" onClick={requestCode} disabled={busy !== null}>
            {busy === "send" ? <><Loader2 size={15} className="animate-spin" /> Sending code…</> : "Send verification code"}
          </button>
        </div>
      )}

      {stage === "code" && (
        <form
          className="p-6 sm:p-8"
          onSubmit={(event) => {
            event.preventDefault();
            void verifyCode();
          }}
        >
          {message && <Feedback kind="success">{message}</Feedback>}
          <label className="mt-5 block">
            <span className="mb-1.5 block text-sm font-medium">Verification code</span>
            <input
              className="app-input w-full text-center font-mono text-2xl font-semibold tracking-[0.3em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              placeholder="000 000"
              aria-describedby="verification-code-status"
              value={displayCode(code)}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
                setCode(digits);
                setError(null);
                if (digits.length === CODE_LENGTH) void verifyCode(digits);
              }}
              required
            />
          </label>
          <p id="verification-code-status" role="status" className="mt-2 text-xs app-muted">
            {busy === "verify" ? "Checking code…" : `${code.length} of ${CODE_LENGTH} digits`}
          </p>
          {error && <Feedback kind="error">{error}</Feedback>}
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <button type="button" className="btn-secondary" disabled={busy !== null} onClick={requestCode}>
              {busy === "send" ? "Sending…" : "Resend code"}
            </button>
            <button type="submit" className="btn-primary" disabled={busy !== null || code.length !== CODE_LENGTH}>
              {busy === "verify" ? <><Loader2 size={15} className="animate-spin" /> Checking…</> : "Confirm code"}
            </button>
          </div>
        </form>
      )}

      {stage === "change" && (
        <form onSubmit={updatePassword} className="p-6 sm:p-8">
          <Feedback kind="success">
            <span className="inline-flex items-center gap-2"><Check size={14} strokeWidth={3} aria-hidden />Code confirmed. Choose your new password within 15 minutes.</span>
          </Feedback>
          <PasswordField
            label="New password"
            value={password}
            onChange={setPassword}
            visible={showPassword}
            onToggle={() => setShowPassword((current) => !current)}
            autoComplete="new-password"
          />
          <PasswordField
            label="Confirm new password"
            value={confirmation}
            onChange={setConfirmation}
            visible={showPassword}
            onToggle={() => setShowPassword((current) => !current)}
            autoComplete="new-password"
          />

          <div className="mt-5 grid gap-2 rounded-xl border app-border bg-[var(--app-panel-2)]/55 p-4 sm:grid-cols-2">
            {requirements.map((requirement) => (
              <p key={requirement.key} className={`flex items-center gap-2 text-xs ${requirement.met ? "text-brand-300" : "app-muted"}`}>
                <span className={`grid h-4 w-4 place-items-center rounded-full ${requirement.met ? "bg-brand-400/15" : "border app-border"}`}>
                  {requirement.met && <Check size={11} strokeWidth={3} aria-hidden />}
                </span>
                {requirement.label}
              </p>
            ))}
            <p className={`flex items-center gap-2 text-xs ${passwordsMatch ? "text-brand-300" : "app-muted"}`}>
              <span className={`grid h-4 w-4 place-items-center rounded-full ${passwordsMatch ? "bg-brand-400/15" : "border app-border"}`}>
                {passwordsMatch && <Check size={11} strokeWidth={3} aria-hidden />}
              </span>
              Passwords match
            </p>
          </div>

          {error && <Feedback kind="error">{error}</Feedback>}
          <div className="mt-6 flex justify-end">
            <button
              type="submit"
              className="btn-primary"
              disabled={busy !== null || !isStrongPassword(password) || !passwordsMatch}
            >
              {busy === "update" ? <><Loader2 size={15} className="animate-spin" /> Updating…</> : "Update password"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function PasswordField({
  label,
  value,
  visible,
  autoComplete,
  onChange,
  onToggle,
}: {
  label: string;
  value: string;
  visible: boolean;
  autoComplete: string;
  onChange: (value: string) => void;
  onToggle: () => void;
}) {
  return (
    <label className="mt-5 block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <span className="relative block">
        <input
          className="app-input w-full pr-11"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
        />
        <button
          type="button"
          onClick={onToggle}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center app-muted hover:text-[var(--app-text)]"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
        </button>
      </span>
    </label>
  );
}

function Feedback({ kind, children }: { kind: "error" | "success"; children: React.ReactNode }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={`mt-4 rounded-lg border px-3 py-2 text-sm ${
        kind === "error"
          ? "border-loss/30 bg-loss/10 text-loss"
          : "border-brand-400/30 bg-brand-400/10 text-brand-300"
      }`}
    >
      {children}
    </p>
  );
}
