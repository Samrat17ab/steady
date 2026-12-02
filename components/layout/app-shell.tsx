"use client";

import { BarChart3, CheckSquare, Grid3x3, House, Settings, Target, WifiOff } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { registerServiceWorker } from "@/lib/push-client";
import { useMe, useOnline } from "@/lib/hooks";
import { cn } from "../ui/primitives";
import { Onboarding } from "./onboarding";
import { Logo } from "../brand/logo";

const NAV = [
  { href: "/today", label: "Today", icon: House },
  { href: "/habits", label: "Habits", icon: Grid3x3 },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/insights", label: "Insights", icon: BarChart3 },
];

const TITLES: [string, string][] = [
  ["/today", "Today"],
  ["/habits", "Habits"],
  ["/tasks", "Task tracker"],
  ["/goals", "Goals"],
  ["/insights", "Insights"],
  ["/reflection", "Reflection"],
  ["/settings", "Settings"],
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const online = useOnline();
  const me = useMe();
  const title = TITLES.find(([p]) => pathname.startsWith(p))?.[1] ?? "";
  const user = me.data?.user;
  useEffect(() => {
    void registerServiceWorker();
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only-focusable fixed left-3 top-3 z-[80] rounded-full bg-accent px-4 py-2 font-display text-sm font-semibold text-on-accent">
        Skip to content
      </a>
      {user?.isDemo && (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-border bg-accent-soft px-4 py-2 text-center text-[13px]">
          <span>You&apos;re in a demo. Data resets in 24 hours.</span>
          {me.data?.signupOpen && (
            <Link href="/signup" className="font-semibold text-accent underline-offset-4 hover:underline">
              Create my own account
            </Link>
          )}
        </div>
      )}
      {!online && (
        <div role="status" className="flex items-center justify-center gap-2 border-b border-border bg-surface-2 px-4 py-2 text-[13px] text-muted">
          <WifiOff className="size-4" aria-hidden /> You&apos;re offline. Changes are paused until you reconnect.
        </div>
      )}

      <header className="sticky top-0 z-40 border-b border-transparent bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1328px] items-center justify-between gap-4 px-4 md:h-20 md:px-6">
          <div className="flex min-w-0 items-center md:w-48">
            {/* The STEADY wordmark on every screen; the page name stays as the (visually hidden) heading. */}
            <Link href="/today" className="rounded-md text-[22px] md:text-2xl">
              <Logo />
            </Link>
            <h1 className="sr-only">{title}</h1>
          </div>
          <nav aria-label="Main" className="hidden rounded-full border border-border bg-surface p-1.5 md:flex">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn("relative flex h-10 items-center gap-2 rounded-full px-4 font-display text-[13px] font-medium transition-colors", active ? "text-accent" : "text-muted hover:text-text")}
                >
                  {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-accent-soft" transition={{ duration: 0.2 }} />}
                  <Icon className="relative size-4" aria-hidden />
                  <span className="relative">{label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="flex justify-end md:w-48">
            <Link
              href="/settings"
              aria-label="Settings"
              aria-current={pathname.startsWith("/settings") ? "page" : undefined}
              className={cn("grid size-11 place-items-center rounded-full hover:bg-surface-2", pathname.startsWith("/settings") ? "text-accent" : "text-muted hover:text-text", !pathname.startsWith("/today") && "max-md:hidden")}
            >
              <Settings className="size-5" aria-hidden />
            </Link>
          </div>
        </div>
      </header>

      <motion.main
        id="main"
        key={pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15 }}
        className="mx-auto w-full max-w-[1328px] flex-1 px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-2 md:px-6 md:pb-12"
      >
        {children}
      </motion.main>

      <nav aria-label="Main" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-lg justify-around px-2 pt-1.5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn("flex min-h-14 min-w-14 flex-col items-center justify-center gap-1 rounded-2xl px-2 font-display text-[11px] font-medium", active ? "text-accent" : "text-muted")}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
      {user && !user.onboarded && !user.isDemo && <Onboarding user={user} />}
    </div>
  );
}
