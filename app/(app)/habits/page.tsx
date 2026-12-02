import type { Metadata } from "next";
import { Suspense } from "react";
import { HabitsScreen } from "@/components/habits/habits-screen";

export const metadata: Metadata = { title: "Habits" };

export default function Page() {
  return (
    <Suspense>
      <HabitsScreen />
    </Suspense>
  );
}
