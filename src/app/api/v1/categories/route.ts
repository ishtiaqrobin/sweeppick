import { NextResponse } from "next/server";
import { apiError, requireV1BearerAuth } from "@/lib/api-auth";
import { getOrCreateCategory, listCategories } from "@/db/queries/categories";
import { createCategoryInputSchema } from "@/lib/validators";

export async function GET(request: Request) {
  const auth = await requireV1BearerAuth(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") || undefined;
  const rows = await listCategories(auth.db, search);

  return NextResponse.json({
    categories: rows.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireV1BearerAuth(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON payload.", 422);
  }

  const parsed = createCategoryInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Category validation failed.",
      422,
      parsed.error.flatten()
    );
  }

  const category = await getOrCreateCategory(auth.db, parsed.data);
  return NextResponse.json(
    {
      id: category.id,
      name: category.name,
      slug: category.slug,
    },
    { status: 201 }
  );
}

