/**
 * Only allow a path inside this app. Browsers read "//host" and "/\host" as another site, and they drop
 * tabs and newlines first, so those are refused too and the rest is checked the way a browser would read it.
 */
export function safeReturnTo(v: unknown, fallback: string): string {
  if (typeof v !== "string" || !v.startsWith("/") || /[\u0000-\u001f\\]/.test(v)) return fallback;
  const here = "http://app.invalid";
  if (!URL.canParse(v, here)) return fallback;
  const url = new URL(v, here);
  if (url.origin !== here || url.pathname.startsWith("//")) return fallback;
  return url.pathname + url.search + url.hash;
}
