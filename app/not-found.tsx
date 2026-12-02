import Link from "next/link";
import { Wordmark } from "@/components/auth/auth-ui";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Wordmark />
      <div className="flex gap-2" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-6 rounded-full border-[1.5px] border-dim" />
        ))}
      </div>
      <h1 className="font-display text-2xl font-bold">This page doesn&apos;t exist</h1>
      <p className="text-muted">The link may be old, or the page has moved.</p>
      <Link href="/today" className="inline-flex h-11 items-center rounded-full bg-accent px-5 font-display text-sm font-semibold text-on-accent">
        Go to Today
      </Link>
    </main>
  );
}
