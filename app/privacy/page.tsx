import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/auth/auth-ui";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 md:py-16">
      <Wordmark />
      <h1 className="mt-10 font-display text-3xl font-bold">Privacy</h1>
      <div className="mt-6 flex flex-col gap-6 text-[15px] leading-relaxed text-muted">
        <section>
          <h2 className="font-display text-lg font-semibold text-text">What is stored</h2>
          <p className="mt-2">
            Your username, an optional display name, your timezone and settings, and the things you add: habits, check-ins, tasks, mindset scores, goals and monthly
            reflections. Your password and recovery key are stored only as one-way hashes. A session cookie keeps you signed in. If you turn on reminders, your
            device&apos;s push subscription is stored so a reminder can reach it.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg font-semibold text-text">What is not</h2>
          <p className="mt-2">No email address, no analytics, no trackers, no ads and no third-party scripts. Nothing is shared with or sold to anyone.</p>
        </section>
        <section>
          <h2 className="font-display text-lg font-semibold text-text">Export or delete</h2>
          <p className="mt-2">
            In Settings → Data you can export everything as JSON or CSV. Settings → Danger zone deletes your account and every row you own, immediately. Demo accounts are
            deleted automatically after 24 hours.
          </p>
        </section>
        <p>
          <Link href="/" className="text-accent hover:underline">
            ← Back to {APP_NAME}
          </Link>
        </p>
      </div>
    </main>
  );
}
