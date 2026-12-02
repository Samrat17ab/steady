"use client";

import { ErrorState } from "@/components/ui/primitives";

/** Error boundary for every signed-in screen, with a retry. */
export default function ScreenError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorState message="Something went wrong on this screen." onRetry={reset} />;
}
