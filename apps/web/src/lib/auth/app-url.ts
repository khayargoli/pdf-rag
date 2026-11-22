/**
 * Public site origin for OAuth redirects.
 * Prefer NEXT_PUBLIC_APP_URL in production so auth never falls back to localhost.
 */
export function getAppOrigin(headerStore: Headers): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }

  const origin = headerStore.get("origin");
  if (origin) {
    return origin.replace(/\/$/, "");
  }

  const host = headerStore.get("x-forwarded-host") || headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") || "https";
  if (host) {
    return `${proto}://${host}`.replace(/\/$/, "");
  }

  throw new Error(
    "Could not determine app URL. Set NEXT_PUBLIC_APP_URL to your production origin (e.g. https://your-app.vercel.app).",
  );
}
