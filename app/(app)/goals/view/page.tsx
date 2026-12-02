import type { Metadata } from "next";
import { Suspense } from "react";
import { GoalDetail } from "@/components/goals/goal-detail";

export const metadata: Metadata = { title: "Goal" };

export default function Page() {
  return (
    <Suspense>
      <GoalDetail />
    </Suspense>
  );
}
