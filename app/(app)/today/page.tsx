import type { Metadata } from "next";
import { Suspense } from "react";
import { TodayScreen } from "@/components/today/today-screen";

export const metadata: Metadata = { title: "Today" };

export default function Page() {
  return (
    <Suspense>
      <TodayScreen />
    </Suspense>
  );
}
