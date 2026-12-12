import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOrCreateSiteSettings, updateSiteSettings } from "@/db/queries/settings";
import { apiError, requireAdminApi } from "@/lib/api-auth";
import { httpUrlSchema } from "@/lib/validators";

const settingsPatchSchema = z.object({
  siteName: z.string().min(2).max(80).optional(),
  tagline: z.string().max(160).optional().nullable(),
  logoUrl: httpUrlSchema.optional().nullable().or(z.literal("")),
  amazonTagUs: z.string().max(64).optional(),
  amazonTagUk: z.string().max(64).optional(),
  amazonTagCa: z.string().max(64).optional(),
  onelinkEnabled: z.boolean().optional(),
  youtubeChannelUrl: httpUrlSchema.optional().nullable().or(z.literal("")),
  authorName: z.string().min(2).max(120).optional(),
  authorBio: z.string().max(1500).optional().nullable(),
  authorAvatarUrl: httpUrlSchema.optional().nullable().or(z.literal("")),
  indexnowKey: z.string().max(64).optional().nullable(),
  disclosureText: z.string().min(10).max(500).optional(),
});

export async function GET(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  const settings = await getOrCreateSiteSettings(auth.db);
  return NextResponse.json({ settings });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminApi(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 422);
  }

  const parsed = settingsPatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid settings input.", 422, parsed.error.flatten());
  }

  const { onelinkEnabled, logoUrl, youtubeChannelUrl, authorAvatarUrl, ...rest } = parsed.data;
  const updated = await updateSiteSettings(auth.db, {
    ...rest,
    ...(onelinkEnabled !== undefined ? { onelinkEnabled: onelinkEnabled ? 1 : 0 } : {}),
    ...(logoUrl !== undefined ? { logoUrl: logoUrl || null } : {}),
    ...(youtubeChannelUrl !== undefined ? { youtubeChannelUrl: youtubeChannelUrl || null } : {}),
    ...(authorAvatarUrl !== undefined ? { authorAvatarUrl: authorAvatarUrl || null } : {}),
  });

  revalidatePath("/", "layout");
  return NextResponse.json({ settings: updated });
}
