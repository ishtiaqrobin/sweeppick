import { describe, expect, it } from "vitest";
import {
  hashApiKey,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth";
import { MAX_PBKDF2_ITERATIONS } from "@/lib/constants";

describe("auth (Cloudflare Workers Web-Crypto)", () => {
  it("hashes and verifies password at 100,000 PBKDF2 iterations", async () => {
    const hash = await hashPassword("CorrectHorse2026!");
    expect(hash.startsWith(`pbkdf2_sha256$${MAX_PBKDF2_ITERATIONS}$`)).toBe(true);

    expect(await verifyPassword("CorrectHorse2026!", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword!", hash)).toBe(false);
  });

  it("rejects PBKDF2 iterations above 100,000 (workerd platform ceiling)", async () => {
    await expect(hashPassword("CorrectHorse2026!", 210_000)).rejects.toThrow(/100000/);
    const invalidStored = "pbkdf2_sha256$210000$00112233445566778899aabbccddeeff$deadbeef";
    expect(await verifyPassword("CorrectHorse2026!", invalidStored)).toBe(false);
  });

  it("signs and verifies HMAC session tokens and rejects tampered or expired tokens", async () => {
    const secret = "super_secret_session_signing_key_at_least_32_bytes";
    const now = 1_765_000_000;
    const token = await signSessionToken("sess_abc123", now + 3600, secret);

    const verified = await verifySessionToken(token, secret, now);
    expect(verified).toEqual({ sessionId: "sess_abc123", expiresAt: now + 3600 });

    // Expired
    expect(await verifySessionToken(token, secret, now + 3601)).toBeNull();

    // Tampered sessionId
    const tampered = token.replace("sess_abc123", "sess_hacked");
    expect(await verifySessionToken(tampered, secret, now)).toBeNull();
  });

  it("hashes API keys deterministically with salt", async () => {
    const h1 = await hashApiKey("bp_live_key_1", "salt_abc");
    const h2 = await hashApiKey("bp_live_key_1", "salt_abc");
    const h3 = await hashApiKey("bp_live_key_1", "different_salt");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toHaveLength(64);
  });
});

