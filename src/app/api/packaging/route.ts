import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const restockSchema = z.object({
  packaging_product_id: z.string().uuid(),
  qty_added: z.coerce.number().int().positive(),
  unit_cost: z.coerce.number().min(0),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("inventory.decant");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = restockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid packaging stock input" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const { data: inv } = await db
    .from("packaging_inventory")
    .select("*")
    .eq("packaging_product_id", parsed.data.packaging_product_id)
    .maybeSingle();

  const prevQty = Number(inv?.qty_on_hand ?? 0);
  const prevCost = Number(inv?.avg_unit_cost ?? 0);
  const newQty = prevQty + parsed.data.qty_added;
  const newAvgCost =
    newQty > 0
      ? (prevQty * prevCost + parsed.data.qty_added * parsed.data.unit_cost) / newQty
      : parsed.data.unit_cost;

  await db.from("packaging_inventory").upsert({
    packaging_product_id: parsed.data.packaging_product_id,
    qty_on_hand: newQty,
    avg_unit_cost: newAvgCost,
    updated_at: new Date().toISOString(),
  });

  await db.from("packaging_movements").insert({
    packaging_product_id: parsed.data.packaging_product_id,
    movement_type: "purchase",
    qty_delta: parsed.data.qty_added,
    previous_qty: prevQty,
    new_qty: newQty,
    unit_cost: parsed.data.unit_cost,
    total_cost: parsed.data.qty_added * parsed.data.unit_cost,
    notes: parsed.data.notes ?? "Manual packaging stock addition",
    created_by: auth.user.id,
  });

  return NextResponse.json({ qty_on_hand: newQty, avg_unit_cost: newAvgCost });
}
