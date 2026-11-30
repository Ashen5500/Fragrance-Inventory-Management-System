import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const productionSchema = z.object({
  product_id: z.string().uuid(),
  source_type: z.enum(["auto", "open_bottle", "sealed_bottle"]).default("auto"),
  additional_packaging_cost: z.coerce.number().min(0).default(0),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        decant_size_ml: z.coerce.number().positive(),
        qty: z.coerce.number().int().positive(),
        selling_price: z.coerce.number().min(0).optional(),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("inventory.decant");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = productionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation error", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const { data, error } = await db.rpc("fn_produce_decants", {
    p_payload: parsed.data,
    p_user_id: auth.user.id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ production: data }, { status: 201 });
}
