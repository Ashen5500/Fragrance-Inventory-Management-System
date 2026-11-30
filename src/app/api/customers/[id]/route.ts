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

  const [custRes, salesRes, paymentsRes] = await Promise.all([
    db.from("customers").select("*").eq("id", id).single(),
    db
      .from("sales")
      .select("*, sale_items(*, products(name, brands(name)))")
      .eq("customer_id", id)
      .order("sale_date", { ascending: false }),
    db
      .from("customer_payments")
      .select("*, payment_methods(name)")
      .eq("customer_id", id)
      .order("payment_date", { ascending: false }),
  ]);

  if (custRes.error) {
    return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  }

  const sales = salesRes.data ?? [];
  const productCounts = new Map<string, { name: string; count: number; spend: number }>();
  const brandCounts = new Map<string, number>();

  for (const s of sales) {
    if (s.status !== "completed") continue;
    for (const item of s.sale_items ?? []) {
      const pName = item.products?.name ?? "Item";
      const prev = productCounts.get(pName) ?? { name: pName, count: 0, spend: 0 };
      prev.count += Number(item.quantity);
      prev.spend += Number(item.line_total);
      productCounts.set(pName, prev);

      const bName = item.products?.brands?.name;
      if (bName) {
        brandCounts.set(bName, (brandCounts.get(bName) ?? 0) + Number(item.line_total));
      }
    }
  }

  const totalSpending = sales
    .filter((s) => s.status === "completed")
    .reduce((sum, s) => sum + Number(s.total_amount), 0);
  const totalProfit = sales
    .filter((s) => s.status === "completed")
    .reduce((sum, s) => sum + Number(s.gross_profit), 0);

  return NextResponse.json({
    customer: custRes.data,
    sales,
    payments: paymentsRes.data ?? [],
    analytics: {
      totalSpending,
      totalProfit,
      favoriteProducts: Array.from(productCounts.values())
        .sort((a, b) => b.spend - a.spend)
        .slice(0, 5),
      topBrands: Array.from(brandCounts.entries())
        .map(([brand, spend]) => ({ brand, spend }))
        .sort((a, b) => b.spend - a.spend)
        .slice(0, 5),
    },
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApi("pos.sell");
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const body = await req.json();
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const { data, error } = await db
    .from("customers")
    .update(body)
    .eq("id", id)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ customer: data });
}
