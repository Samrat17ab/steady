"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Download, LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import { RecoveryKeyPanel } from "@/components/auth/auth-ui";
import { api, ApiClientError, errorMessage } from "@/lib/api";
import { useMe } from "@/lib/hooks";
import { withBase } from "@/lib/config";
import { currentSubscription, disablePushOnDevice, enablePushOnDevice, isIos, isStandalone, pushSupported } from "@/lib/push-client";
import type { HabitListItem, Me } from "@/lib/types";
import { Modal } from "../ui/overlay";
import { Button, Card, Dot, ErrorState, Field, Micro, Segmented, Skeleton, Toggle } from "../ui/primitives";
import { TimezoneSelect } from "../ui/timezone-select";
import { useToast } from "../ui/toast";

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const NOT_IN_DEMO = "Not available in the demo";

function Section({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <Card id={id} className="flex flex-col gap-5">
      <h2 className="micro">{title}</h2>
      {children}
    </Card>
  );
}

function useSaveMe() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: Partial<Me> & { onboarded?: boolean }) => api("/me", { method: "PATCH", body }),
    onSuccess: () => {
      qc.invalidateQueries();
      toast.show({ message: "Saved." });
    },
    onError: (e) => toast.show({ message: errorMessage(e), tone: "error" }),
  });
}

function ProfileAndTime({ user }: { user: Me }) {
  const save = useSaveMe();
  const [name, setName] = useState(user.displayName ?? "");
  const [tz, setTz] = useState(user.timezone);
  return (
    <>
      <Section title="Profile">
        <Field label="Username" value={user.username} readOnly disabled hint="Usernames can't be changed." />
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ displayName: name.trim() || null });
          }}
        >
          <Field className="flex-1" label="Display name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" variant="subtle" loading={save.isPending}>
            Save
          </Button>
        </form>
      </Section>
      <Section title="Time">
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ timezone: tz });
          }}
        >
          <div className="flex-1">
            <TimezoneSelect value={tz} onChange={setTz} />
          </div>
          <Button type="submit" variant="subtle" className="mb-7" disabled={tz === user.timezone}>
            Save
          </Button>
        </form>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-muted">Week starts on</span>
          <Segmented label="Week starts on" value={String(user.weekStart) as "0" | "1"} onChange={(v) => save.mutate({ weekStart: Number(v) as 0 | 1 })} options={[{ value: "0", label: "Sunday" }, { value: "1", label: "Monday" }]} />
        </div>
        <p className="text-xs text-muted">Changing these only affects how days are counted from now on. Past check-ins keep their dates.</p>
      </Section>
    </>
  );
}

function Reminders({ user, vapid }: { user: Me; vapid: string | null }) {
  const save = useSaveMe();
  const toast = useToast();
  const [onDevice, setOnDevice] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void currentSubscription().then((s) => setOnDevice(!!s));
  }, []);
  if (user.isDemo) return <p className="text-sm text-muted">{NOT_IN_DEMO}</p>;
  const iosHint = isIos() && !isStandalone();
  return (
    <>
      <Toggle checked={user.nudgeEnabled} onChange={(v) => save.mutate({ nudgeEnabled: v })} label="Streak-at-risk reminder" description="One notification per evening, only when a streak isn't checked yet." />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
          Time
          <select value={user.nudgeTime} onChange={(e) => save.mutate({ nudgeTime: e.target.value })} className="h-11 rounded-[13px] border border-border bg-surface-2 px-3 text-[15px] text-text">
            {TIMES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
          Minimum streak
          <select value={user.nudgeMinStreak} onChange={(e) => save.mutate({ nudgeMinStreak: Number(e.target.value) })} className="h-11 rounded-[13px] border border-border bg-surface-2 px-3 text-[15px] text-text">
            {[1, 2, 3, 5, 7, 14, 21, 30].map((n) => (
              <option key={n} value={n}>
                {n} day{n === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </label>
      </div>
      {iosHint && <p className="rounded-[13px] bg-accent-soft p-3 text-sm">On iPhone, add this app to your Home Screen first (Share → Add to Home Screen), then enable reminders here.</p>}
      <div className="flex flex-wrap gap-2">
        {onDevice ? (
          <Button variant="subtle" onClick={async () => { await disablePushOnDevice(); setOnDevice(false); toast.show({ message: "Reminders turned off on this device." }); }}>
            Turn off on this device
          </Button>
        ) : (
          <Button
            variant="subtle"
            loading={busy}
            disabled={!pushSupported() && !iosHint}
            onClick={async () => {
              setBusy(true);
              const r = await enablePushOnDevice(vapid).catch((e) => ({ ok: false as const, reason: errorMessage(e) }));
              setBusy(false);
              if (r.ok) {
                setOnDevice(true);
                if (!user.nudgeEnabled) save.mutate({ nudgeEnabled: true });
                toast.show({ message: "Reminders are on for this device." });
              } else toast.show({ message: r.reason, tone: "error" });
            }}
          >
            Enable on this device
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={!onDevice}
          onClick={async () => {
            try {
              await api("/push/test", { method: "POST" });
              toast.show({ message: "Test notification sent." });
            } catch (e) {
              toast.show({ message: errorMessage(e), tone: "error" });
            }
          }}
        >
          Send test notification
        </Button>
      </div>
    </>
  );
}

function ArchivedHabits() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["habits", "archived"], queryFn: () => api<{ habits: HabitListItem[] }>("/habits?archived=true") });
  const [deleting, setDeleting] = useState<HabitListItem | null>(null);
  const [typed, setTyped] = useState("");
  if (!q.data) return <Skeleton className="h-16" />;
  if (!q.data.habits.length) return <p className="text-sm text-muted">No archived habits.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {q.data.habits.map((h) => (
        <li key={h.id} className="flex min-h-12 items-center gap-3 rounded-[13px] bg-surface-2 px-3.5">
          <Dot color={h.color} />
          <span className="flex-1 text-sm">{h.name}</span>
          <Button size="sm" variant="ghost" onClick={async () => { await api(`/habits/${h.id}/restore`, { method: "POST" }); qc.invalidateQueries(); toast.show({ message: `${h.name} restored.` }); }}>
            Restore
          </Button>
          <Button size="sm" variant="ghost" className="text-danger" onClick={() => { setDeleting(h); setTyped(""); }}>
            Delete
          </Button>
        </li>
      ))}
      <Modal open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} title={`Delete ${deleting?.name}?`} description="This removes the habit and all its check-ins for good.">
        <form className="flex flex-col gap-4" onSubmit={async (e) => { e.preventDefault(); if (!deleting || typed !== deleting.name) return; await api(`/habits/${deleting.id}`, { method: "DELETE" }); setDeleting(null); qc.invalidateQueries(); }}>
          <Field label={`Type "${deleting?.name}" to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          <Button type="submit" variant="danger" disabled={typed !== deleting?.name}>
            Delete habit
          </Button>
        </form>
      </Modal>
    </ul>
  );
}

function Security({ user, sessions }: { user: Me; sessions: { id: string; label: string; lastSeenAt: number; current: boolean }[] }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [keyPw, setKeyPw] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  if (user.isDemo) return <p className="text-sm text-muted">{NOT_IN_DEMO}</p>;
  return (
    <>
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api("/me/password", { method: "POST", body: { currentPassword: current, newPassword: next } });
            setCurrent("");
            setNext("");
            setErrors({});
            qc.invalidateQueries({ queryKey: ["me"] });
            toast.show({ message: "Password changed. Other devices were signed out." });
          } catch (err) {
            setErrors(err instanceof ApiClientError && err.fields ? err.fields : { newPassword: errorMessage(err) });
          }
        }}
      >
        <p className="font-medium">Change password</p>
        <Field label="Current password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.currentPassword} />
        <Field label="New password" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} error={errors.newPassword} hint="At least 10 characters, not containing your username." />
        <Button type="submit" variant="subtle" className="self-start" disabled={!current || next.length < 10}>
          Change password
        </Button>
      </form>
      <div className="flex flex-col gap-2 border-t border-border pt-5">
        <p className="font-medium">Recovery key</p>
        <p className="text-sm text-muted">Generate a new key if you lost the old one. The old key stops working.</p>
        <Button variant="subtle" className="self-start" onClick={() => { setKeyOpen(true); setNewKey(null); setKeyPw(""); }}>
          Regenerate recovery key
        </Button>
      </div>
      <div className="flex flex-col gap-2 border-t border-border pt-5">
        <p className="font-medium">Devices</p>
        <ul className="flex flex-col gap-1 text-sm">
          {sessions.map((s) => (
            <li key={s.id} className="flex justify-between gap-3 text-muted">
              <span>
                {s.label} {s.current && <span className="text-accent">· this device</span>}
              </span>
              <span className="num text-xs">{new Date(s.lastSeenAt).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
        <Button variant="subtle" className="self-start" disabled={sessions.length < 2} onClick={async () => { await api("/me/logout-others", { method: "POST" }); qc.invalidateQueries({ queryKey: ["me"] }); toast.show({ message: "Other devices signed out." }); }}>
          Log out of other devices
        </Button>
      </div>
      <Modal open={keyOpen} onOpenChange={setKeyOpen} title={newKey ? "Your new recovery key" : "Regenerate recovery key"}>
        {newKey ? (
          <RecoveryKeyPanel recoveryKey={newKey} username={user.username} onContinue={() => setKeyOpen(false)} />
        ) : (
          <form className="flex flex-col gap-4" onSubmit={async (e) => { e.preventDefault(); try { const r = await api<{ recoveryKey: string }>("/me/recovery-key", { method: "POST", body: { password: keyPw } }); setNewKey(r.recoveryKey); } catch (err) { toast.show({ message: errorMessage(err), tone: "error" }); } }}>
            <Field label="Current password" type="password" autoComplete="current-password" value={keyPw} onChange={(e) => setKeyPw(e.target.value)} />
            <Button type="submit" disabled={!keyPw}>
              Generate new key
            </Button>
          </form>
        )}
      </Modal>
    </>
  );
}

function AiTokens({ user }: { user: Me }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["tokens"], queryFn: () => api<{ tokens: { id: string; name: string; lastUsedAt: number | null; createdAt: number }[] }>("/tokens"), enabled: !user.isDemo });
  const [name, setName] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  if (user.isDemo) return <p className="text-sm text-muted">{NOT_IN_DEMO}</p>;
  const endpoint = typeof window !== "undefined" ? `${location.origin}${withBase("/api/mcp")}` : withBase("/api/mcp");
  const snippet = JSON.stringify({ mcpServers: { steady: { type: "http", url: endpoint, headers: { Authorization: "Bearer <your token>" } } } }, null, 2);
  return (
    <>
      <p className="text-sm text-muted">Connect an AI assistant (Claude, ChatGPT or any MCP client) so it can read your habits and log check-ins for you. Each token works only on your data.</p>
      <form
        className="flex items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await api<{ token: string }>("/tokens", { method: "POST", body: { name } });
            setCreated(r.token);
            setName("");
            qc.invalidateQueries({ queryKey: ["tokens"] });
          } catch (err) {
            toast.show({ message: errorMessage(err), tone: "error" });
          }
        }}
      >
        <Field className="flex-1" label="Token name" placeholder="e.g. Claude on my laptop" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="subtle" disabled={!name.trim()}>
          Create token
        </Button>
      </form>
      {created && (
        <div className="flex flex-col gap-2 rounded-[13px] border border-accent/40 bg-accent-soft p-4">
          <p className="text-sm font-medium">Copy this token now. It won&apos;t be shown again.</p>
          <code className="break-all rounded-lg bg-bg p-3 font-mono text-sm">{created}</code>
          <Button size="sm" variant="subtle" className="self-start" onClick={() => { navigator.clipboard.writeText(created); toast.show({ message: "Token copied." }); }}>
            <Copy className="size-3.5" aria-hidden /> Copy
          </Button>
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {q.data?.tokens.map((t) => (
          <li key={t.id} className="flex min-h-12 items-center gap-3 rounded-[13px] bg-surface-2 px-3.5 text-sm">
            <span className="flex-1">{t.name}</span>
            <span className="text-xs text-muted">
              Created {new Date(t.createdAt).toLocaleDateString()} · {t.lastUsedAt ? `used ${new Date(t.lastUsedAt).toLocaleDateString()}` : "never used"}
            </span>
            <Button size="sm" variant="ghost" className="text-danger" onClick={async () => { await api(`/tokens/${t.id}`, { method: "DELETE" }); qc.invalidateQueries({ queryKey: ["tokens"] }); toast.show({ message: "Token revoked." }); }}>
              Revoke
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Connection details</p>
        <pre className="overflow-x-auto rounded-[13px] bg-bg p-4 font-mono text-xs leading-relaxed text-muted">{snippet}</pre>
        <p className="text-xs text-muted">
          In Claude: Settings → Connectors → Add custom connector, paste the URL and add the Authorization header. In ChatGPT: Settings → Connectors → Create, use the same URL and header. Endpoint: <code>{endpoint}</code>
        </p>
      </div>
    </>
  );
}

function DangerZone({ user }: { user: Me }) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <p className="text-sm text-muted">Delete your account and every habit, check-in, task, goal and reflection. This can&apos;t be undone.</p>
      <Button variant="danger" className="self-start" onClick={() => setOpen(true)}>
        Delete account
      </Button>
      <Modal open={open} onOpenChange={setOpen} title="Delete your account?" description="Everything is removed immediately.">
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("/me", { method: "DELETE", body: { password: pw || "demo", username: typed } });
              location.assign(withBase("/"));
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
        >
          {!user.isDemo && <Field label="Current password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />}
          <Field label={`Type your username (${user.username}) to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button type="submit" variant="danger" disabled={typed !== user.username || (!user.isDemo && !pw)}>
            Delete everything
          </Button>
        </form>
      </Modal>
    </>
  );
}

export function SettingsScreen() {
  const me = useMe();
  const save = useSaveMe();
  if (me.isError) return <ErrorState message="Couldn't load settings." onRetry={() => me.refetch()} />;
  if (!me.data) return <Skeleton className="h-[600px]" />;
  const { user, sessions, vapidPublicKey } = me.data;
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <ProfileAndTime key={`${user.displayName}-${user.timezone}`} user={user} />
      <Section title="Streaks">
        <Toggle checked={user.autoFreeze} onChange={(v) => save.mutate({ autoFreeze: v })} label="Auto-freeze" description="Each daily habit gets one freeze a week. When you miss a scheduled day and your streak is 2 or more, a freeze covers it automatically. Unused freezes don't carry over." />
      </Section>
      <Section title="Reminder">
        <Reminders user={user} vapid={vapidPublicKey} />
      </Section>
      <Section title="Habits">
        <Micro>Archived</Micro>
        <ArchivedHabits />
      </Section>
      <Section title="Data">
        {user.isDemo ? (
          <p className="text-sm text-muted">{NOT_IN_DEMO}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <a href={withBase("/api/v1/export?format=json")} className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-surface-2 px-5 font-display text-sm font-semibold hover:border-border-strong">
              <Download className="size-4" aria-hidden /> Export JSON
            </a>
            <a href={withBase("/api/v1/export?format=csv")} className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-surface-2 px-5 font-display text-sm font-semibold hover:border-border-strong">
              <Download className="size-4" aria-hidden /> Export CSV
            </a>
          </div>
        )}
      </Section>
      <Section title="Security">
        <Security user={user} sessions={sessions} />
      </Section>
      <Section title="AI assistant" id="ai">
        <AiTokens user={user} />
      </Section>
      <Section title="Danger zone">
        <DangerZone user={user} />
      </Section>
      <Button
        variant="ghost"
        className="self-center"
        onClick={async () => {
          await api("/auth/logout", { method: "POST" });
          location.assign(withBase("/login"));
        }}
      >
        <LogOut className="size-4" aria-hidden /> Log out
      </Button>
    </div>
  );
}
