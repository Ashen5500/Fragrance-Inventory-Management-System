import { NextRequest, NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getAllGatewayStatuses } from "@/lib/payments/gateway";

export async function GET() {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const [settingsRes, methodsRes, taxRes] = await Promise.all([
    db.from("business_settings").select("*").limit(1).maybeSingle(),
    db.from("payment_methods").select("*").order("sort_order"),
    db.from("tax_rules").select("*").order("name"),
  ]);

  return NextResponse.json({
    settings: settingsRes.data ?? null,
    paymentMethods: methodsRes.data ?? [],
    taxRules: taxRes.data ?? [],
    gateways: getAllGatewayStatuses(),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireStaffApi("settings.manage");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const db = createAdminSupabaseClient() ?? auth.supabase;

  if (body.action === "add_payment_method") {
    const code = String(body.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");
    const { data, error } = await db
      .from("payment_methods")
      .insert({
        code,
        name: body.name,
        category: body.category ?? "other",
        is_gateway: false,
        is_active: true,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ paymentMethod: data }, { status: 201 });
  }

  if (body.action === "toggle_payment_method") {
    const { data, error } = await db
      .from("payment_methods")
      .update({ is_active: Boolean(body.is_active) })
      .eq("id", body.id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ paymentMethod: data });
  }

  const { data: existing } = await db.from("business_settings").select("*").limit(1).single();
  const { data, error } = await db
    .from("business_settings")
    .update(body)
    .eq("id", existing.id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await db.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "settings_updated",
    module: "settings",
    record_id: existing.id,
    previous_value: existing,
    new_value: data,
  });

  return NextResponse.json({ settings: data });
}
