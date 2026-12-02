import { Activity, Grid3x3, Snowflake } from "lucide-react";
import Link from "next/link";
import { PORTFOLIO_URL, Wordmark } from "@/components/auth/auth-ui";
import { Logo } from "@/components/brand/logo";
import { APP_NAME, APP_TAGLINE, withBase } from "@/lib/config";

const FEATURES = [
  { icon: Grid3x3, title: "One grid for every rhythm", body: "Daily, weekly and monthly habits side by side, with glowing check dots and a score line for every day." },
  { icon: Snowflake, title: "Streaks that forgive", body: "A weekly freeze covers a missed day, and a minimum version keeps the streak alive on hard days." },
  { icon: Activity, title: "Insights about how you feel", body: "Log energy, focus and motivation, and see which habits actually move them." },
];

export default function Landing() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-20 max-w-[1280px] items-center justify-between px-4 md:px-6">
        <Wordmark />
        <nav className="flex items-center gap-2" aria-label="Account">
          <Link href="/login" className="inline-flex h-11 items-center rounded-full px-4 font-display text-sm font-semibold text-muted hover:text-text">
            Log in
          </Link>
          <Link href="/demo" className="inline-flex h-11 items-center rounded-full bg-accent px-5 font-display text-sm font-semibold text-on-accent hover:bg-accent-hover hover:shadow-glow">
            Try the demo
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-[1280px] px-4 md:px-6">
        <section className="flex flex-col items-center pb-12 pt-10 text-center md:pt-20">
          <Logo className="mb-8 text-[52px] md:text-[76px]" />
          <h1 className="max-w-3xl font-display text-4xl font-bold leading-[1.05] tracking-tight md:text-6xl">{APP_TAGLINE}</h1>
          <p className="mt-5 max-w-xl text-base text-muted md:text-lg">Check in in seconds, keep streaks without guilt, and learn which habits make your days better.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/demo" className="inline-flex h-12 items-center rounded-full bg-accent px-6 font-display font-semibold text-on-accent hover:bg-accent-hover hover:shadow-glow">
              Try the demo
            </Link>
            <Link href="/login" className="inline-flex h-12 items-center rounded-full border border-border bg-surface px-6 font-display font-semibold hover:border-border-strong">
              Log in
            </Link>
          </div>
        </section>

        <div className="card overflow-hidden p-2 md:p-3">
          {/* Real screenshot of the Habits grid from a demo account (scripts/capture-screenshot.mjs). */}
          <picture>
            <img src={withBase("/screenshot-habits.webp")} width={1600} height={1000} alt={`The ${APP_NAME} Habits grid: a month of daily habits with blue check dots, a daily score line and streak stats`} className="block h-auto w-full rounded-[14px]" />
          </picture>
        </div>

        <section className="grid gap-4 py-14 md:grid-cols-3" aria-label="Features">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="card p-6">
              <span className="grid size-11 place-items-center rounded-full bg-accent-soft text-accent" aria-hidden>
                <Icon className="size-5" />
              </span>
              <h2 className="mt-4 font-display text-lg font-bold">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 border-t border-border px-4 py-8 text-sm text-muted md:px-6">
        <a href={PORTFOLIO_URL} className="hover:text-text">
          ← Back to portfolio
        </a>
        <Link href="/privacy" className="hover:text-text">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
