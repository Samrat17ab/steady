import type { Metadata } from "next";
import { Suspense } from "react";
import { GoalsScreen } from "@/components/goals/goals-screen";

export const metadata: Metadata = { title: "Goals" };

export default function Page() {
  return (
    <Suspense>
      <GoalsScreen />
    </Suspense>
  );
}
