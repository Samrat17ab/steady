import type { Metadata } from "next";
import { Suspense } from "react";
import { ReflectionScreen } from "@/components/insights/reflection-screen";

export const metadata: Metadata = { title: "Reflection" };

export default function Page() {
  return (
    <Suspense>
      <ReflectionScreen />
    </Suspense>
  );
}
