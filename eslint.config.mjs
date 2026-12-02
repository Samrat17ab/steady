import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Static export has no image optimizer; images are pre-sized WebP/PNG files.
      "@next/next/no-img-element": "off",
      // After sign-in, sign-out and recovery a full navigation is deliberate, so the
      // Pages middleware sees the new session cookie on the next document request.
      "@next/next/no-location-assign-relative-destination": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", ".wrangler/**", "playwright-report/**", "test-results/**", "public/sw.js"]),
]);
