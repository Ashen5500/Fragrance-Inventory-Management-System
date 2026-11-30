import { NextRequest, NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/domain/rbac";

export async function GET(req: NextRequest) {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;
  const db = createAdminSupabaseClient() ?? auth.supabase;
  const canViewProfit = hasPermission(auth.user.role_code, "reports.profit", auth.user.permissions);

  const status = req.nextUrl.searchParams.get("status");
  let query = db
    .from("sales")
    .select(
      `
      *,
      customers(id, name, phone),
      users(full_name),
      sale_items(*, products(name, sku)),
      sale_payments(*, payment_methods(name, code))
    `
    )
    .order("sale_date", { ascending: false })
    .limit(200);

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const sales = (data ?? []).map((s) => ({
    ...s,
    total_cost: canViewProfit ? Number(s.total_cost) : 0,
    gross_profit: canViewProfit ? Number(s.gross_profit) : 0,
  }));

  return NextResponse.json({ sales, canViewProfit });
}
