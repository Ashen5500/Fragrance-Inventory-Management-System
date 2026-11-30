import { NextRequest, NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const [purchaseRes, paymentsRes] = await Promise.all([
    db
      .from("purchases")
      .select("*, suppliers(*), purchase_items(*, products(name, sku, bottle_size_ml))")
      .eq("id", id)
      .single(),
    db
      .from("supplier_payments")
      .select("*, payment_methods(name)")
      .eq("purchase_id", id)
      .order("payment_date", { ascending: false }),
  ]);

  if (purchaseRes.error) {
    return NextResponse.json({ error: "Purchase not found" }, { status: 404 });
  }

  return NextResponse.json({
    purchase: purchaseRes.data,
    payments: paymentsRes.data ?? [],
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApi("purchase.create");
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const body = await req.json();
  const db = createAdminSupabaseClient() ?? auth.supabase;

  if (body.status === "cancelled") {
    const { data, error } = await db
      .from("purchases")
      .update({ status: "cancelled" })
      .eq("id", id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ purchase: data });
  }

  return NextResponse.json({ error: "Unsupported update" }, { status: 400 });
}
