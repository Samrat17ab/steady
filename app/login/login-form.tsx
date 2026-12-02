"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { AuthCard, PasswordToggle, PORTFOLIO_URL } from "@/components/auth/auth-ui";
import { Button, Field } from "@/components/ui/primitives";
import { api, errorMessage } from "@/lib/api";
import { safeNext } from "@/lib/domain/auth-rules";

export function LoginForm() {
  const params = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/auth/login", { method: "POST", body: { username, password, remember } });
      location.assign(safeNext(params.get("next")));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to your dashboard."
      footer={
        <>
          <p>
            New here?{" "}
            <Link href="/signup" className="font-semibold text-accent hover:underline">
              Create account
            </Link>
          </p>
          <Link href="/demo" className="font-semibold text-accent hover:underline">
            Try the demo
          </Link>
          <a href={PORTFOLIO_URL} className="hover:text-text">
            ← Back to portfolio
          </a>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Username" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={username} onChange={(e) => setUsername(e.target.value)} />
        <Field
          label="Password"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          trailing={<PasswordToggle shown={show} onToggle={() => setShow(!show)} />}
        />
        <div className="flex items-center justify-between gap-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4.5 accent-[var(--c-accent)]" />
            Keep me signed in
          </label>
          <Link href="/recover" className="text-sm text-muted hover:text-text">
            Forgot password?
          </Link>
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" loading={busy} disabled={!username || !password}>
          Log in
        </Button>
      </form>
    </AuthCard>
  );
}
