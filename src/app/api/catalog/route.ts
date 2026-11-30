import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const catalogSchema = z.object({
  kind: z.enum(["brand", "category"]),
  name: z.string().min(2),
  country: z.string().optional(),
  description: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("products.manage");
  if (!auth.ok) return auth.response;
  const body = await req.json();
  const parsed = catalogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  if (parsed.data.kind === "brand") {
    const { data, error } = await db
      .from("brands")
      .insert({ name: parsed.data.name, country: parsed.data.country ?? null })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ item: data }, { status: 201 });
  }

  const slug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const { data, error } = await db
    .from("categories")
    .insert({ name: parsed.data.name, slug, description: parsed.data.description ?? null })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ item: data }, { status: 201 });
}
