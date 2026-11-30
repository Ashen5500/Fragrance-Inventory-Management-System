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

  const [supRes, purchasesRes, poRes, paymentsRes] = await Promise.all([
    db.from("suppliers").select("*").eq("id", id).single(),
    db
      .from("purchases")
      .select("*")
      .eq("supplier_id", id)
      .order("purchase_date", { ascending: false }),
    db
      .from("purchase_orders")
      .select("*")
      .eq("supplier_id", id)
      .order("order_date", { ascending: false }),
    db
      .from("supplier_payments")
      .select("*, payment_methods(name)")
      .eq("supplier_id", id)
      .order("payment_date", { ascending: false }),
  ]);

  if (supRes.error) {
    return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  }

  return NextResponse.json({
    supplier: supRes.data,
    purchases: purchasesRes.data ?? [],
    purchaseOrders: poRes.data ?? [],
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

  const { data, error } = await db
    .from("suppliers")
    .update(body)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ supplier: data });
}
