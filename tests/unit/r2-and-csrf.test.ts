import { describe, expect, it } from "vitest";
import { generateMediaKey, validateImageUpload } from "@/lib/r2";
import { verifyCsrfOrigin } from "@/lib/csrf";

describe("R2 media validation & CSRF protection", () => {
  it("accepts WebP under 5MB and rejects unsupported MIME or oversized files", () => {
    expect(validateImageUpload("image/webp", 450_000)).toBeNull();
    expect(validateImageUpload("image/svg+xml", 12_000)?.code).toBe("INVALID_MIME");
    expect(validateImageUpload("image/webp", 6 * 1024 * 1024)?.code).toBe("FILE_TOO_LARGE");
    expect(validateImageUpload("image/webp", 0)?.code).toBe("EMPTY_FILE");

    const key = generateMediaKey("Example Robot Vacuum Hero.png", "image/webp", new Date("2026-12-10T00:00:00Z"));
    expect(key).toMatch(/^posts\/2026\/12\/[0-9a-f]{8}-example-robot-vacuum-hero\.webp$/);
  });

  it("blocks cross-origin POST requests while allowing same-origin POST and GET", () => {
    const validPost = new Request("https://sweeppick.com/api/admin/posts", {
      method: "POST",
      headers: {
        host: "sweeppick.com",
        origin: "https://sweeppick.com",
      },
    });
    expect(verifyCsrfOrigin(validPost)).toBe(true);

    const evilPost = new Request("https://sweeppick.com/api/admin/affiliate/toggle", {
      method: "POST",
      headers: {
        host: "sweeppick.com",
        origin: "https://evil-attacker.com",
      },
    });
    expect(verifyCsrfOrigin(evilPost)).toBe(false);

    const safeGet = new Request("https://sweeppick.com/api/admin/posts", {
      method: "GET",
    });
    expect(verifyCsrfOrigin(safeGet)).toBe(true);
  });
});

