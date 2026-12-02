"use client";

import { Check, Copy, Download, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/config";
import { Button } from "../ui/primitives";

export const PORTFOLIO_URL = process.env.NEXT_PUBLIC_PORTFOLIO_URL || "https://samratlamsal24.com.np";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight ${className}`}>
      <span className="grid size-8 place-items-center rounded-full bg-accent text-on-accent" aria-hidden>
        <Check className="size-4.5" strokeWidth={3} />
      </span>
      {APP_NAME}
    </Link>
  );
}

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Wordmark className="mb-8" />
      <div className="card w-full max-w-[420px] p-6 md:p-8">
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
      {footer && <div className="mt-6 flex flex-col items-center gap-3 text-sm text-muted">{footer}</div>}
    </main>
  );
}

export function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown} className="grid size-10 place-items-center rounded-full text-muted hover:text-text">
      {shown ? <EyeOff className="size-4.5" aria-hidden /> : <Eye className="size-4.5" aria-hidden />}
    </button>
  );
}

const LABELS = ["Very weak", "Weak", "Fair", "Strong", "Very strong"];

/** zxcvbn strength meter. The dictionary is loaded lazily so it never weighs down other pages. */
export function useStrength(password: string, inputs: string[]): number | null {
  const [score, setScore] = useState<number | null>(null);
  const key = inputs.join("|");
  useEffect(() => {
    let cancelled = false;
    if (!password) {
      queueMicrotask(() => !cancelled && setScore(null));
      return () => {
        cancelled = true;
      };
    }
    void (async () => {
      const [{ ZxcvbnFactory }, common] = await Promise.all([import("@zxcvbn-ts/core"), import("@zxcvbn-ts/language-common")]);
      const z = new ZxcvbnFactory({ dictionary: { ...common.dictionary }, graphs: common.adjacencyGraphs });
      if (!cancelled) setScore(z.check(password, key.split("|")).score);
    })();
    return () => {
      cancelled = true;
    };
  }, [password, key]);
  return score;
}

export function StrengthMeter({ score }: { score: number | null }) {
  if (score === null) return null;
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i < score ? (score >= 2 ? "bg-accent" : "bg-danger") : "bg-surface-2"}`} />
        ))}
      </div>
      <span className={`text-xs ${score >= 2 ? "text-muted" : "text-danger"}`}>{LABELS[score]}</span>
    </div>
  );
}

/** Shown once after sign-up or recovery. The user must confirm they saved it. */
export function RecoveryKeyPanel({ recoveryKey, username, onContinue }: { recoveryKey: string; username: string; onContinue: () => void }) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const download = () => {
    const blob = new Blob([`${APP_NAME} recovery key\nUsername: ${username}\nRecovery key: ${recoveryKey}\n\nKeep this somewhere safe. It's the only way to reset your password.\n`], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${APP_NAME.toLowerCase()}-recovery-key.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">This is the only way to reset your password. It won&apos;t be shown again.</p>
      <output className="block rounded-[13px] border border-border bg-surface-2 p-4 text-center font-mono text-lg tracking-wider text-text break-all" aria-label="Your recovery key">
        {recoveryKey}
      </output>
      <div className="flex gap-2">
        <Button
          variant="subtle"
          className="flex-1"
          onClick={async () => {
            await navigator.clipboard.writeText(recoveryKey);
            setCopied(true);
          }}
        >
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
        <Button variant="subtle" className="flex-1" onClick={download}>
          <Download className="size-4" aria-hidden />
          Download
        </Button>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="size-5 accent-[var(--c-accent)]" />
        I&apos;ve saved my recovery key
      </label>
      <Button disabled={!saved} onClick={onContinue}>
        Continue
      </Button>
    </div>
  );
}
