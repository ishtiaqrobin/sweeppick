import { desc, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  clickEvents,
  manualProducts,
  media,
  redirects,
  type ManualProductRecord,
  type MediaRecord,
  type RedirectRecord,
} from "@/db/schema";

export async function listManualProducts(db: AppDatabase, limit = 100): Promise<ManualProductRecord[]> {
  return db.select().from(manualProducts).orderBy(desc(manualProducts.updatedAt)).limit(limit);
}

export async function upsertManualProduct(
  db: AppDatabase,
  input: {
    asin: string;
    asinUk?: string | null;
    asinCa?: string | null;
    title: string;
    brand?: string | null;
    model?: string | null;
    imageUrl?: string | null;
    imageAlt?: string | null;
    specs?: Record<string, string>;
    suctionPa?: number | null;
    navigationType?: (typeof manualProducts.$inferInsert)["navigationType"];
    obstacleAvoidance?: string | null;
    mopType?: (typeof manualProducts.$inferInsert)["mopType"];
    dockFunctions?: string[];
    batteryMinutes?: number | null;
    dustbinMl?: number | null;
    waterTankMl?: number | null;
    heightCm?: number | null;
    noiseDb?: number | null;
    floorTypes?: string[];
    petHairSuitability?: string | null;
    appVoiceSupport?: string | null;
    ourRating?: number | null;
    ourVerdict?: string | null;
    pros?: string[];
    cons?: string[];
    bestFor?: string | null;
  },
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<ManualProductRecord> {
  const cleanAsin = input.asin.trim().toUpperCase();
  const payload = {
    asin: cleanAsin,
    asinUk: input.asinUk?.trim().toUpperCase() || null,
    asinCa: input.asinCa?.trim().toUpperCase() || null,
    title: input.title.trim(),
    brand: input.brand ?? null,
    model: input.model ?? null,
    imageUrl: input.imageUrl ?? null,
    imageAlt: input.imageAlt ?? null,
    specsJson: JSON.stringify(input.specs ?? {}),
    suctionPa: input.suctionPa ?? null,
    navigationType: input.navigationType ?? null,
    obstacleAvoidance: input.obstacleAvoidance ?? null,
    mopType: input.mopType ?? null,
    dockFunctionsJson: JSON.stringify(input.dockFunctions ?? []),
    batteryMinutes: input.batteryMinutes ?? null,
    dustbinMl: input.dustbinMl ?? null,
    waterTankMl: input.waterTankMl ?? null,
    heightCm: input.heightCm ?? null,
    noiseDb: input.noiseDb ?? null,
    floorTypesJson: JSON.stringify(input.floorTypes ?? []),
    petHairSuitability: input.petHairSuitability ?? null,
    appVoiceSupport: input.appVoiceSupport ?? null,
    ourRating: input.ourRating ?? null,
    ourVerdict: input.ourVerdict ?? null,
    prosJson: JSON.stringify(input.pros ?? []),
    consJson: JSON.stringify(input.cons ?? []),
    bestFor: input.bestFor ?? null,
    createdAt: nowSec,
    updatedAt: nowSec,
  };

  return db
    .insert(manualProducts)
    .values(payload)
    .onConflictDoUpdate({
      target: manualProducts.asin,
      set: {
        asinUk: payload.asinUk,
        asinCa: payload.asinCa,
        title: payload.title,
        brand: payload.brand,
        model: payload.model,
        imageUrl: payload.imageUrl,
        imageAlt: payload.imageAlt,
        specsJson: payload.specsJson,
        suctionPa: payload.suctionPa,
        navigationType: payload.navigationType,
        obstacleAvoidance: payload.obstacleAvoidance,
        mopType: payload.mopType,
        dockFunctionsJson: payload.dockFunctionsJson,
        batteryMinutes: payload.batteryMinutes,
        dustbinMl: payload.dustbinMl,
        waterTankMl: payload.waterTankMl,
        heightCm: payload.heightCm,
        noiseDb: payload.noiseDb,
        floorTypesJson: payload.floorTypesJson,
        petHairSuitability: payload.petHairSuitability,
        appVoiceSupport: payload.appVoiceSupport,
        ourRating: payload.ourRating,
        ourVerdict: payload.ourVerdict,
        prosJson: payload.prosJson,
        consJson: payload.consJson,
        bestFor: payload.bestFor,
        updatedAt: nowSec,
      },
    })
    .returning()
    .get();
}

export async function insertMediaRecord(
  db: AppDatabase,
  input: {
    r2Key: string;
    url: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    width?: number | null;
    height?: number | null;
    altText?: string | null;
  },
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<MediaRecord> {
  return db
    .insert(media)
    .values({
      r2Key: input.r2Key,
      url: input.url,
      filename: input.filename,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      width: input.width ?? null,
      height: input.height ?? null,
      altText: input.altText ?? null,
      createdAt: nowSec,
    })
    .returning()
    .get();
}

export async function listMediaRecords(db: AppDatabase, limit = 60): Promise<MediaRecord[]> {
  return db.select().from(media).orderBy(desc(media.createdAt)).limit(limit);
}

export async function recordClickEvent(
  db: AppDatabase,
  input: {
    postId?: number | null;
    asin?: string | null;
    country?: string | null;
    placement?: string | null;
  },
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<void> {
  await db.insert(clickEvents).values({
    postId: input.postId ?? null,
    asin: input.asin ? input.asin.trim().toUpperCase() : null,
    country: input.country ? input.country.toLowerCase() : "other",
    placement: input.placement ?? "inline",
    clickedAt: nowSec,
  });
}

export async function findRedirectByPath(
  db: AppDatabase,
  fromPath: string
): Promise<RedirectRecord | undefined> {
  const normalized = fromPath.startsWith("/") ? fromPath : `/${fromPath}`;
  return db.select().from(redirects).where(eq(redirects.fromPath, normalized)).get();
}

