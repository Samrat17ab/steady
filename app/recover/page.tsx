"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthCard, PasswordToggle, RecoveryKeyPanel, StrengthMeter, useStrength } from "@/components/auth/auth-ui";
import { Button, Field } from "@/components/ui/primitives";
import { api, ApiClientError } from "@/lib/api";
import { passwordProblem } from "@/lib/domain/auth-rules";
import { withBase } from "@/lib/config";

export default function RecoverPage() {
  const [username, setUsername] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [newKey, setNewKey] = useState<string | null>(null);
  const score = useStrength(password, [username]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = passwordProblem(password, username) ?? (score !== null && score < 2 ? "Choose a stronger password." : null);
    if (p) return setFieldErrors({ newPassword: p });
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const r = await api<{ recoveryKey: string }>("/auth/recover", { method: "POST", body: { username, recoveryKey, newPassword: password } });
      setNewKey(r.recoveryKey);
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) setFieldErrors(err.fields);
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  if (newKey) {
    return (
      <AuthCard title="Your new recovery key" subtitle="Your password is reset and other devices are signed out. Your old key no longer works.">
        <RecoveryKeyPanel recoveryKey={newKey} username={username.toLowerCase()} onContinue={() => location.assign(withBase("/today"))} />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Reset your password"
      subtitle="Use the recovery key you saved when you created your account."
      footer={
        <Link href="/login" className="hover:text-text">
          ← Back to log in
        </Link>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Username" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
        <Field label="Recovery key" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autoCapitalize="characters" spellCheck={false} value={recoveryKey} onChange={(e) => setRecoveryKey(e.target.value)} />
        <div className="flex flex-col gap-2">
          <Field
            label="New password"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.newPassword}
            trailing={<PasswordToggle shown={show} onToggle={() => setShow(!show)} />}
          />
          <StrengthMeter score={score} />
        </div>
        {error && !fieldErrors.newPassword && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" loading={busy} disabled={!username || !recoveryKey || !password}>
          Reset password
        </Button>
      </form>
    </AuthCard>
  );
}
