// Stateless session token: "<expiryEpochSeconds>.<hex HMAC-SHA256 of expiry>".
// Uses Web Crypto so it works in both the proxy and server code.
export const SESSION_COOKIE = "crehub_session";
export const SESSION_DAYS = 30;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  // Fallback: derive the signing key from values that are already secret on the server.
  // Changing APP_PASSWORD then also signs every device out, which is what you'd want.
  const pw = process.env.APP_PASSWORD;
  const db = process.env.DATABASE_URL;
  if (!pw || !db) throw new Error("Set SESSION_SECRET, or APP_PASSWORD and DATABASE_URL");
  return `derived:${pw}:${db}`;
}

async function hmac(message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionToken(): Promise<{ token: string; expires: Date }> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  return { token: `${exp}.${await hmac(`crehub:${exp}`)}`, expires: new Date(exp * 1000) };
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (!exp || !sig || exp < Date.now() / 1000) return false;
  return safeEqual(sig, await hmac(`crehub:${exp}`));
}

export async function checkPassword(input: string): Promise<boolean> {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return false;
  // Compare HMACs so the comparison is constant-time regardless of length.
  return safeEqual(await hmac(`pw:${input}`), await hmac(`pw:${expected}`));
}
