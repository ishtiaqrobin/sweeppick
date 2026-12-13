/**
 * Signed draft-preview tokens: `<postId>.<expiresAtUnix>.<hmacHex>`.
 * HMAC-SHA256 with SESSION_SECRET (same pattern as session tokens).
 * Preview URLs are noindex and expire (default 7 days).
 */
const encoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return bytesToHex(new Uint8Array(sig));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signPreviewToken(
  postId: number,
  secret: string,
  ttlSec = 7 * 24 * 60 * 60,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<string> {
  const payload = `preview.${postId}.${nowSec + ttlSec}`;
  return `${payload}.${await hmacHex(secret, payload)}`;
}

export async function verifyPreviewToken(
  token: string | null | undefined,
  postId: number,
  secret: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "preview") return false;
  const [, idRaw, expRaw, sig] = parts;
  if (Number(idRaw) !== postId) return false;
  const exp = Number(expRaw);
  if (!Number.isInteger(exp) || exp <= nowSec) return false;
  const expected = await hmacHex(secret, `preview.${idRaw}.${expRaw}`);
  return timingSafeEqual(sig.toLowerCase(), expected.toLowerCase());
}
