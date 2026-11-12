/**
 * Admin session token: "<expires-ms>.<hmac>". Signed with
 * ADMIN_SESSION_SECRET using Web Crypto, so it verifies in proxy.ts and in
 * server code alike. There's one admin, so no user id is stored.
 */
export const SESSION_COOKIE = "diffed_admin";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 14; // 14 days, in seconds

const encoder = new TextEncoder();

async function sign(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Compare without leaking where the strings differ. */
function equal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionToken(secret: string): Promise<string> {
  const expires = String(Date.now() + SESSION_MAX_AGE * 1000);
  return `${expires}.${await sign(expires, secret)}`;
}

export async function verifySessionToken(token: string | undefined, secret: string | undefined): Promise<boolean> {
  if (!token || !secret) return false;
  const [expires, sig] = token.split(".");
  if (!expires || !sig || Number(expires) < Date.now()) return false;
  return equal(sig, await sign(expires, secret));
}

/** Check a typed password against ADMIN_PASSWORD by comparing HMACs of both. */
export async function passwordMatches(input: string, password: string, secret: string): Promise<boolean> {
  return equal(await sign(`pw:${input}`, secret), await sign(`pw:${password}`, secret));
}
