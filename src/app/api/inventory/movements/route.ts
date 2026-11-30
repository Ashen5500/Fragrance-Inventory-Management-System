import { NextRequest, NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(req: NextRequest) {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const type = req.nextUrl.searchParams.get("type");
  const productId = req.nextUrl.searchParams.get("product_id");

  let query = db
    .from("inventory_movements")
    .select("*, products(name, sku), users(full_name)")
    .order("created_at", { ascending: false })
    .limit(200);

  if (type && type !== "all") query = query.eq("movement_type", type);
  if (productId) query = query.eq("product_id", productId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ movements: data ?? [] });
}
