import {
  MAX_PBKDF2_ITERATIONS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
} from "./constants";

const encoder = new TextEncoder();

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    throw new Error("Invalid hex string");
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateRandomHex(byteLength = 32): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Hashes a password with PBKDF2-SHA256 strictly capped at 100,000 iterations
 * (Cloudflare Workers workerd platform ceiling).
 * Output format: pbkdf2_sha256$<iterations>$<salt_hex>$<hash_hex>
 */
export async function hashPassword(
  password: string,
  iterations: number = MAX_PBKDF2_ITERATIONS
): Promise<string> {
  if (iterations <= 0 || iterations > MAX_PBKDF2_ITERATIONS) {
    throw new Error(
      `PBKDF2 iterations must be between 1 and ${MAX_PBKDF2_ITERATIONS} for Cloudflare Workers compatibility (got ${iterations}).`
    );
  }

  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password.normalize("NFKC")),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations,
    },
    keyMaterial,
    256
  );

  const saltHex = bytesToHex(salt);
  const hashHex = bytesToHex(new Uint8Array(derivedBits));
  return `pbkdf2_sha256$${iterations}$${saltHex}$${hashHex}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") {
    return false;
  }

  const iterations = Number(parts[1]);
  const saltHex = parts[2];
  const expectedHashHex = parts[3];

  if (
    !Number.isInteger(iterations) ||
    iterations <= 0 ||
    iterations > MAX_PBKDF2_ITERATIONS ||
    !saltHex ||
    !expectedHashHex
  ) {
    return false;
  }

  try {
    const salt = hexToBytes(saltHex);
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      encoder.encode(password.normalize("NFKC")),
      { name: "PBKDF2" },
      false,
      ["deriveBits"]
    );

    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer,
        iterations,
      },
      keyMaterial,
      256
    );

    const actualHashHex = bytesToHex(new Uint8Array(derivedBits));
    return timingSafeEqualHex(actualHashHex, expectedHashHex);
  } catch {
    return false;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/**
 * Signs a session cookie payload: `<sessionId>.<expiresAtUnix>.<hmacHex>`
 * Ultra-fast (<0.3ms) so middleware can verify signature & expiry without hitting D1.
 */
export async function signSessionToken(
  sessionId: string,
  expiresAtUnix: number,
  secret: string
): Promise<string> {
  const payload = `${sessionId}.${expiresAtUnix}`;
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return `${payload}.${bytesToHex(new Uint8Array(sig))}`;
}

export async function verifySessionToken(
  token: string,
  secret: string,
  nowUnix: number = Math.floor(Date.now() / 1000)
): Promise<{ sessionId: string; expiresAt: number } | null> {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [sessionId, expiresRaw, sigHex] = parts;
  const expiresAt = Number(expiresRaw);
  if (!sessionId || !Number.isInteger(expiresAt) || expiresAt <= nowUnix) {
    return null;
  }

  try {
    const payload = `${sessionId}.${expiresRaw}`;
    const key = await importHmacKey(secret);
    const expectedSig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
    const expectedHex = bytesToHex(new Uint8Array(expectedSig));

    if (!timingSafeEqualHex(sigHex.toLowerCase(), expectedHex.toLowerCase())) {
      return null;
    }

    return { sessionId, expiresAt };
  } catch {
    return null;
  }
}

export async function hashApiKey(rawKey: string, salt: string): Promise<string> {
  return sha256Hex(`${salt}:${rawKey}`);
}

export function buildSessionCookieHeader(
  signedToken: string,
  isProduction: boolean,
  maxAgeSec: number = SESSION_TTL_SECONDS
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${signedToken}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (isProduction) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookieHeader(isProduction: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isProduction) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

