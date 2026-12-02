"use client";

import { useMemo } from "react";
import { Field } from "./primitives";

/** Searchable IANA timezone input (native datalist). */
export function TimezoneSelect({ value, onChange, error }: { value: string; onChange: (tz: string) => void; error?: string | null }) {
  const zones = useMemo(() => {
    try {
      return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone");
    } catch {
      return ["UTC"];
    }
  }, []);
  return (
    <>
      <Field label="Timezone" list="tz-options" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" spellCheck={false} error={error} hint="Days start at midnight in this timezone." />
      <datalist id="tz-options">
        {zones.map((z) => (
          <option key={z} value={z} />
        ))}
      </datalist>
    </>
  );
}
