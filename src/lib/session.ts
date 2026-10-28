// Server-only sign-in. Credentials and the signing secret are server env vars
// (DASHBOARD_USERNAME, DASHBOARD_PASSWORD, SESSION_SECRET), never in the browser bundle.
// The session cookie is "<expiry ms>.<HMAC-SHA256 of the expiry>", so it cannot be made
// without SESSION_SECRET. Web Crypto only, so it also runs in proxy.ts.

export const SESSION_COOKIE = "bess_session";
export const SESSION_MAX_AGE = 60 * 60 * 12; // seconds

const encoder = new TextEncoder();

function secret(): string | null {
  const value = process.env.SESSION_SECRET;
  return value && value.length >= 32 ? value : null;
}

async function hmacKey(value: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(value), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function toBase64Url(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  try {
    const raw = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export function authConfigured(): boolean {
  return Boolean(secret() && process.env.DASHBOARD_USERNAME && process.env.DASHBOARD_PASSWORD);
}

/** Compares through HMACs so the check takes the same time whatever the input. */
export async function checkCredentials(username: string, password: string): Promise<boolean> {
  const key = secret();
  const user = process.env.DASHBOARD_USERNAME;
  const pass = process.env.DASHBOARD_PASSWORD;
  if (!key || !user || !pass) return false;
  const k = await hmacKey(key);
  const given = await crypto.subtle.sign("HMAC", k, encoder.encode(`${username}\n${password}`));
  return crypto.subtle.verify("HMAC", k, given, encoder.encode(`${user}\n${pass}`));
}

export async function createSession(): Promise<string> {
  const key = secret();
  if (!key) throw new Error("SESSION_SECRET is not set");
  const expires = String(Date.now() + SESSION_MAX_AGE * 1000);
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(key), encoder.encode(expires));
  return `${expires}.${toBase64Url(signature)}`;
}

export async function verifySession(token: string | undefined): Promise<boolean> {
  const key = secret();
  if (!key || !token) return false;
  const [expires, signature] = token.split(".");
  if (!expires || !signature || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return false;
  const bytes = fromBase64Url(signature);
  if (!bytes) return false;
  return crypto.subtle.verify("HMAC", await hmacKey(key), bytes, encoder.encode(expires));
}
