import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { manualProducts } from "@/db/schema";
import {
  fetchProductFromCreatorsApi,
  type CreatorsApiConfig,
} from "./creators-api";

export interface ResolvedProduct {
  asin: string;
  title: string;
  brand: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  priceDisplay: string | null;
  rating: number | null;
  verdict: string | null;
  bestFor: string | null;
  pros: string[];
  cons: string[];
  specs: Record<string, string>;
  source: "creators_api" | "manual";
}

export interface ProductSourceOptions {
  creatorsApiEnabled: boolean;
  creatorsConfig?: CreatorsApiConfig;
  fetchImpl?: typeof fetch;
  nowSec?: number;
}

function safeParseArray(jsonStr: string | null | undefined): string[] {
  if (!jsonStr) return [];
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function safeParseRecord(jsonStr: string | null | undefined): Record<string, string> {
  if (!jsonStr) return {};
  try {
    const parsed = JSON.parse(jsonStr);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.fromEntries(
        Object.entries(parsed).map(([k, v]) => [String(k), String(v)])
      );
    }
    return {};
  } catch {
    return {};
  }
}

export async function getProductByAsin(
  asin: string,
  db: AppDatabase,
  options: ProductSourceOptions
): Promise<ResolvedProduct | null> {
  const upperAsin = asin.trim().toUpperCase();

  if (
    options.creatorsApiEnabled &&
    options.creatorsConfig?.clientId &&
    options.creatorsConfig?.clientSecret
  ) {
    const apiItem = await fetchProductFromCreatorsApi(
      upperAsin,
      db,
      options.creatorsConfig,
      options.fetchImpl,
      options.nowSec
    );
    if (apiItem) {
      return {
        asin: upperAsin,
        title: apiItem.title,
        brand: apiItem.brand ?? null,
        imageUrl: apiItem.imageUrl ?? null,
        imageAlt: apiItem.title,
        priceDisplay: apiItem.offerFresh ? apiItem.priceDisplay ?? null : null,
        rating: apiItem.rating ?? null,
        verdict: null,
        bestFor: null,
        pros: apiItem.features?.slice(0, 4) ?? [],
        cons: [],
        specs: {},
        source: "creators_api",
      };
    }
  }

  const manual = await db
    .select()
    .from(manualProducts)
    .where(eq(manualProducts.asin, upperAsin))
    .get();

  if (!manual) return null;

  return {
    asin: manual.asin,
    title: manual.title,
    brand: manual.brand ?? null,
    imageUrl: manual.imageUrl ?? null,
    imageAlt: manual.imageAlt || manual.title,
    // Static prices are never exposed when Creators API is disabled per Amazon compliance
    priceDisplay: null,
    rating: manual.ourRating ?? null,
    verdict: manual.ourVerdict ?? null,
    bestFor: manual.bestFor ?? null,
    pros: safeParseArray(manual.prosJson),
    cons: safeParseArray(manual.consJson),
    specs: safeParseRecord(manual.specsJson),
    source: "manual",
  };
}

