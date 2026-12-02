"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthCard, PasswordToggle, PORTFOLIO_URL, RecoveryKeyPanel, StrengthMeter, useStrength } from "@/components/auth/auth-ui";
import { Button, Field } from "@/components/ui/primitives";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import { api, ApiClientError } from "@/lib/api";
import { passwordProblem, usernameProblem } from "@/lib/domain/auth-rules";
import { useDebounced, useLocalTimezone } from "@/lib/hooks";
import { withBase } from "@/lib/config";

export default function SignupPage() {
  const detectedTz = useLocalTimezone();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [tz, setTz] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [result, setResult] = useState<{ username: string; recoveryKey: string } | null>(null);
  const [availability, setAvailability] = useState<{ for: string; available: boolean; reason: string | null } | null>(null);

  const timezone = tz ?? detectedTz;
  const debounced = useDebounced(username.trim().toLowerCase(), 400);
  const score = useStrength(password, [username, displayName]);

  useEffect(() => {
    if (!debounced || usernameProblem(debounced)) return;
    let cancelled = false;
    api<{ available: boolean; reason: string | null }>(`/auth/username-available?u=${encodeURIComponent(debounced)}`)
      .then((r) => !cancelled && setAvailability({ for: debounced, ...r }))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  const uLocal = username ? usernameProblem(username) : null;
  const avail = availability?.for === username.trim().toLowerCase() ? availability : null;
  const pLocal = password ? passwordProblem(password, username) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (usernameProblem(username)) next.username = usernameProblem(username)!;
    if (passwordProblem(password, username)) next.password = passwordProblem(password, username)!;
    else if (score !== null && score < 2) next.password = "Choose a stronger password.";
    if (confirm !== password) next.confirm = "Passwords don't match.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setFormError(null);
    try {
      const r = await api<{ username: string; recoveryKey: string }>("/auth/signup", { method: "POST", body: { username, password, displayName: displayName || null, timezone } });
      setResult(r);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === "signups_closed") setClosed(true);
        if (err.fields) setErrors(err.fields);
        else setFormError(err.message);
      } else setFormError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (closed) {
    return (
      <AuthCard title="Sign-ups are closed" subtitle="New accounts aren't being created right now.">
        <Link href="/demo" className="inline-flex h-11 w-full items-center justify-center rounded-full bg-accent font-display text-sm font-semibold text-on-accent">
          Try the demo instead
        </Link>
      </AuthCard>
    );
  }

  if (result) {
    return (
      <AuthCard title="Save your recovery key" subtitle={`Account created for ${result.username}.`}>
        <RecoveryKeyPanel recoveryKey={result.recoveryKey} username={result.username} onContinue={() => location.assign(withBase("/today"))} />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle="Just a username and password. No email needed."
      footer={
        <>
          <p>
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-accent hover:underline">
              Log in
            </Link>
          </p>
          <a href={PORTFOLIO_URL} className="hover:text-text">
            ← Back to portfolio
          </a>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          value={username}
          onChange={(e) => setUsername(e.target.value.toLowerCase())}
          error={errors.username ?? (username.length >= 3 ? uLocal : null) ?? (avail && !avail.available ? avail.reason : null)}
          hint={
            avail?.available && !uLocal ? (
              <span className="flex items-center gap-1.5 text-accent">
                <Check className="size-3.5" aria-hidden /> Available
              </span>
            ) : (
              "3–20 lowercase letters, numbers or underscores."
            )
          }
        />
        <div className="flex flex-col gap-2">
          <Field
            label="Password"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password ?? (password.length >= 10 ? pLocal : null)}
            hint="At least 10 characters."
            trailing={<PasswordToggle shown={show} onToggle={() => setShow(!show)} />}
          />
          <StrengthMeter score={score} />
        </div>
        <Field
          label="Confirm password"
          type={show ? "text" : "password"}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm ?? (confirm && confirm !== password ? "Passwords don't match." : null)}
          trailing={confirm && confirm === password ? <Check className="mr-3 size-4 text-accent" aria-label="Matches" /> : confirm ? <X className="mr-3 size-4 text-danger" aria-hidden /> : null}
        />
        <Field label="Display name (optional)" maxLength={40} value={displayName} onChange={(e) => setDisplayName(e.target.value)} hint="Used in greetings." />
        <TimezoneSelect value={timezone} onChange={setTz} error={errors.timezone} />
        {formError && (
          <p role="alert" className="text-sm text-danger">
            {formError}
          </p>
        )}
        <Button type="submit" loading={busy}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
