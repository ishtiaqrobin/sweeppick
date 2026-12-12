import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { productCache } from "@/db/schema";
import { log } from "./logger";

export interface CreatorsApiConfig {
  clientId: string;
  clientSecret: string;
  partnerTag: string;
  marketplace?: string;
}

export interface CachedCreatorProduct {
  asin: string;
  title: string;
  brand?: string | null;
  imageUrl?: string | null;
  detailPageUrl?: string | null;
  priceDisplay?: string | null;
  rating?: number | null;
  features?: string[];
  offerFresh: boolean;
}

const INFO_TTL_SECONDS = 24 * 60 * 60; // 24 hours (Amazon Creators API rule)
const OFFER_TTL_SECONDS = 60 * 60; // 1 hour (Amazon Creators API rule)

let inMemoryToken: { accessToken: string; expiresAtSec: number } | null = null;

export function clearCreatorsTokenCache(): void {
  inMemoryToken = null;
}

export async function getCreatorsAccessToken(
  config: CreatorsApiConfig,
  fetchImpl: typeof fetch = fetch,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<string> {
  if (inMemoryToken && inMemoryToken.expiresAtSec - 300 > nowSec) {
    return inMemoryToken.accessToken;
  }

  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: config.clientId,
    client_secret: config.clientSecret,
    scope: "creators::product_data",
  });

  const res = await fetchImpl("https://api.amazon.com/auth/o2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`Creators API OAuth failed with HTTP ${res.status}`);
  }

  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) {
    throw new Error("Creators API OAuth response missing access_token");
  }

  inMemoryToken = {
    accessToken: json.access_token,
    expiresAtSec: nowSec + (json.expires_in ?? 3600),
  };

  return json.access_token;
}

async function fetchWithBackoff(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch = fetch,
  maxRetries = 2
): Promise<Response> {
  let attempt = 0;
  while (true) {
    const res = await fetchImpl(url, init);
    if (res.status !== 429 || attempt >= maxRetries) {
      return res;
    }
    const delayMs = 500 * Math.pow(2, attempt);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    attempt += 1;
  }
}

export async function fetchProductFromCreatorsApi(
  asin: string,
  db: AppDatabase,
  config: CreatorsApiConfig,
  fetchImpl: typeof fetch = fetch,
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<CachedCreatorProduct | null> {
  const upperAsin = asin.trim().toUpperCase();
  const cached = await db
    .select()
    .from(productCache)
    .where(eq(productCache.asin, upperAsin))
    .get();

  if (cached) {
    const infoFresh = nowSec - cached.infoCachedAt < INFO_TTL_SECONDS;
    const offerFresh = nowSec - cached.offerCachedAt < OFFER_TTL_SECONDS;

    if (infoFresh && offerFresh) {
      const parsed = JSON.parse(cached.dataJson) as Omit<CachedCreatorProduct, "offerFresh">;
      return { ...parsed, offerFresh: true };
    }
  }

  try {
    const token = await getCreatorsAccessToken(config, fetchImpl, nowSec);
    const marketplace = config.marketplace || "www.amazon.com";

    const res = await fetchWithBackoff(
      "https://creatorsapi.amazon.com/v1/getItems",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "x-marketplace": marketplace,
        },
        body: JSON.stringify({
          partnerTag: config.partnerTag,
          itemIds: [upperAsin],
          resources: [
            "ItemInfo.Title",
            "ItemInfo.ByLineInfo",
            "ItemInfo.Features",
            "Images.Primary.Large",
            "Offers.Listings.Price",
            "CustomerReviews.StarRating",
          ],
        }),
      },
      fetchImpl
    );

    if (!res.ok) {
      throw new Error(`Creators API getItems HTTP ${res.status}`);
    }

    const payload = (await res.json()) as {
      itemsResult?: {
        items?: Array<{
          asin?: string;
          detailPageURL?: string;
          itemInfo?: {
            title?: { displayValue?: string };
            byLineInfo?: { brand?: { displayValue?: string } };
            features?: { displayValues?: string[] };
          };
          images?: { primary?: { large?: { url?: string } } };
          offers?: { listings?: Array<{ price?: { displayAmount?: string } }> };
          customerReviews?: { starRating?: { value?: number } };
        }>;
      };
    };

    const item = payload.itemsResult?.items?.[0];
    if (!item) return null;

    const normalized: Omit<CachedCreatorProduct, "offerFresh"> = {
      asin: upperAsin,
      title: item.itemInfo?.title?.displayValue || upperAsin,
      brand: item.itemInfo?.byLineInfo?.brand?.displayValue ?? null,
      imageUrl: item.images?.primary?.large?.url ?? null,
      detailPageUrl: item.detailPageURL ?? null,
      priceDisplay: item.offers?.listings?.[0]?.price?.displayAmount ?? null,
      rating: item.customerReviews?.starRating?.value ?? null,
      features: item.itemInfo?.features?.displayValues ?? [],
    };

    await db
      .insert(productCache)
      .values({
        asin: upperAsin,
        marketplace: "US",
        dataJson: JSON.stringify(normalized),
        infoCachedAt: nowSec,
        offerCachedAt: nowSec,
      })
      .onConflictDoUpdate({
        target: productCache.asin,
        set: {
          dataJson: JSON.stringify(normalized),
          infoCachedAt: nowSec,
          offerCachedAt: nowSec,
        },
      });

    return { ...normalized, offerFresh: true };
  } catch (err) {
    log("warn", "Creators API fallback triggered", { asin: upperAsin, error: String(err) });
    if (cached && nowSec - cached.infoCachedAt < INFO_TTL_SECONDS) {
      const parsed = JSON.parse(cached.dataJson) as Omit<CachedCreatorProduct, "offerFresh">;
      // Never display stale price older than 1 hour per Amazon policy
      return { ...parsed, priceDisplay: null, offerFresh: false };
    }
    return null;
  }
}

