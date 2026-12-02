"use client";

import { BASE_PATH, withBase } from "./config";

// The service worker only exists so Steady can be installed as an app.
// Steady sends no notifications of any kind.
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register(withBase("/sw.js"), { scope: `${BASE_PATH}/` });
  } catch {
    return null;
  }
}
