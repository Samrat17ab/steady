"use client";

import { useEffect, useRef, useState } from "react";
import { AuthCard } from "@/components/auth/auth-ui";
import { Button } from "@/components/ui/primitives";
import { api, errorMessage } from "@/lib/api";
import { withBase } from "@/lib/config";

/** /demo is a shareable link. Data is only ever created by the POST, never by the GET. */
export default function DemoPage() {
  const [state, setState] = useState<"working" | "error" | "idle">("working");
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  async function start() {
    setState("working");
    setError(null);
    try {
      await api("/demo", { method: "POST", body: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } });
      location.replace(withBase("/today"));
    } catch (e) {
      setError(errorMessage(e));
      setState("error");
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, []);

  return (
    <AuthCard title={state === "error" ? "Couldn't start the demo" : "Setting up your demo…"} subtitle="A private sandbox with 90 days of sample data. It resets in 24 hours.">
      <div aria-live="polite" className="flex flex-col gap-4">
        {state === "working" && (
          <div className="flex justify-center gap-2 py-4" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="size-6 animate-pulse rounded-full bg-accent" style={{ animationDelay: `${i * 120}ms`, opacity: 0.35 + i * 0.13 }} />
            ))}
          </div>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button variant={state === "error" ? "primary" : "subtle"} onClick={start} loading={state === "working"}>
          {state === "error" ? "Try again" : "Start the demo"}
        </Button>
      </div>
    </AuthCard>
  );
}
