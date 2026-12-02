/**
 * Security headers for every response. Next.js static export emits inline
 * bootstrap scripts and can't use per-request nonces, so script-src allows
 * 'unsafe-inline' (see DECISIONS.md). Everything else is locked to 'self'.
 */
export function securityHeaders(url: URL): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Security-Policy": [
      "default-src 'self'",
      "img-src 'self' data: blob:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "connect-src 'self'",
      "worker-src 'self'",
      "manifest-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join("; "),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "X-Frame-Options": "DENY",
  };
  if (url.protocol === "https:") h["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  return h;
}
