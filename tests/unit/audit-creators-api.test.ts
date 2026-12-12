import { describe, it, expect, vi } from "vitest";
import { getCreatorsAccessToken, clearCreatorsTokenCache } from "@/lib/creators-api";

describe("AUDIT: Creators API token handling", () => {
  it("AUDIT-C1: throws on non-OK OAuth response", async () => {
    clearCreatorsTokenCache();
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
    } as Response);

    await expect(
      getCreatorsAccessToken(
        { clientId: "x", clientSecret: "y", partnerTag: "example-20" },
        mockFetch as unknown as typeof fetch
      )
    ).rejects.toThrow("OAuth failed");
  });

  it("AUDIT-C2: throws when access_token missing", async () => {
    clearCreatorsTokenCache();
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ expires_in: 3600 }),
    } as Response);

    await expect(
      getCreatorsAccessToken(
        { clientId: "x", clientSecret: "y", partnerTag: "example-20" },
        mockFetch as unknown as typeof fetch
      )
    ).rejects.toThrow("missing access_token");
  });

  it("AUDIT-C3: caches token and reuses it", async () => {
    clearCreatorsTokenCache();
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ access_token: "tok123", expires_in: 3600 }),
    } as Response);

    const config = { clientId: "x", clientSecret: "y", partnerTag: "example-20" };
    const t1 = await getCreatorsAccessToken(config, mockFetch as unknown as typeof fetch, 1000);
    const t2 = await getCreatorsAccessToken(config, mockFetch as unknown as typeof fetch, 1100);

    expect(t1).toBe("tok123");
    expect(t2).toBe("tok123");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("AUDIT-C4: refreshes token 5 min before expiry", async () => {
    clearCreatorsTokenCache();
    let callCount = 0;
    const mockFetch = vi.fn().mockImplementation(async () => {
      callCount += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: `tok${callCount}`, expires_in: 3600 }),
      } as Response;
    });

    const config = { clientId: "x", clientSecret: "y", partnerTag: "example-20" };
    await getCreatorsAccessToken(config, mockFetch as unknown as typeof fetch, 1000);
    // 3600 - 300 = 3300 seconds later, token should refresh
    const t2 = await getCreatorsAccessToken(
      config,
      mockFetch as unknown as typeof fetch,
      1000 + 3301
    );

    expect(t2).toBe("tok2");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("AUDIT-C5: sends correct OAuth body", async () => {
    clearCreatorsTokenCache();
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ access_token: "tok", expires_in: 3600 }),
    } as Response);

    await getCreatorsAccessToken(
      { clientId: "myid", clientSecret: "mysecret", partnerTag: "example-20" },
      mockFetch as unknown as typeof fetch
    );

    const call = mockFetch.mock.calls[0];
    expect(call[0]).toBe("https://api.amazon.com/auth/o2/token");
    expect(call[1].method).toBe("POST");
    expect(call[1].body).toContain("grant_type=client_credentials");
    expect(call[1].body).toContain("client_id=myid");
    expect(call[1].body).toContain("client_secret=mysecret");
  });
});
