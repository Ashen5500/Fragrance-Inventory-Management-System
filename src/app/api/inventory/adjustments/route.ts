import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/domain/rbac";

const createAdjustmentSchema = z.object({
  product_id: z.string().uuid(),
  reason: z.enum([
    "damage",
    "leakage",
    "theft",
    "expiry",
    "counting_error",
    "internal_use",
    "promotional_use",
    "other",
  ]),
  bottle_delta: z.coerce.number().int().default(0),
  ml_delta: z.coerce.number().default(0),
  unit_delta: z.coerce.number().default(0),
  notes: z.string().optional(),
});

const actionSchema = z.object({
  adjustment_id: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
});

export async function GET() {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const { data, error } = await db
    .from("stock_adjustments")
    .select(
      "*, products(name, sku, bottle_size_ml), requester:users!stock_adjustments_requested_by_fkey(full_name), approver:users!stock_adjustments_approved_by_fkey(full_name)"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ adjustments: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("inventory.adjust");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = createAdjustmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid adjustment input" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const [prodRes, balRes, settingsRes] = await Promise.all([
    db.from("products").select("*").eq("id", parsed.data.product_id).single(),
    db.from("inventory_balances").select("*").eq("product_id", parsed.data.product_id).maybeSingle(),
    db.from("business_settings").select("*").limit(1).maybeSingle(),
  ]);

  if (!prodRes.data) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const avgCostMl = Number(balRes.data?.avg_cost_per_ml ?? 0);
  const avgUnitCost = Number(balRes.data?.avg_unit_cost ?? 0);
  const totalMlChange =
    parsed.data.ml_delta + parsed.data.bottle_delta * Number(prodRes.data.bottle_size_ml ?? 0);
  const costImpact =
    Math.abs(totalMlChange * avgCostMl) + Math.abs(parsed.data.unit_delta * avgUnitCost);

  const threshold = Number(settingsRes.data?.stock_adjustment_approval_threshold_lkr ?? 5000);
  const requireApproval = Boolean(settingsRes.data?.require_adjustment_approval ?? true);
  const canApprove = hasPermission(
    auth.user.role_code,
    "inventory.approve_adjustment",
    auth.user.permissions
  );

  const adjNumber = `ADJ-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random()
    .toString(36)
    .slice(2, 7)
    .toUpperCase()}`;

  const { data: adj, error } = await db
    .from("stock_adjustments")
    .insert({
      adjustment_number: adjNumber,
      product_id: parsed.data.product_id,
      reason: parsed.data.reason,
      bottle_delta: parsed.data.bottle_delta,
      ml_delta: parsed.data.ml_delta,
      unit_delta: parsed.data.unit_delta,
      cost_impact: Math.round(costImpact * 100) / 100,
      status: "pending_approval",
      notes: parsed.data.notes ?? null,
      requested_by: auth.user.id,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Auto-apply if approval not required or below threshold & user can approve
  if ((!requireApproval || costImpact <= threshold) && canApprove) {
    const { error: rpcError } = await db.rpc("fn_apply_stock_adjustment", {
      p_adjustment_id: adj.id,
      p_action: "approve",
      p_user_id: auth.user.id,
    });
    if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 400 });
    }
    return NextResponse.json({ adjustment: { ...adj, status: "approved" } }, { status: 201 });
  }

  return NextResponse.json({ adjustment: adj }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireStaffApi("inventory.approve_adjustment");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid approval payload" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const { data, error } = await db.rpc("fn_apply_stock_adjustment", {
    p_adjustment_id: parsed.data.adjustment_id,
    p_action: parsed.data.action,
    p_user_id: auth.user.id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ result: data });
}
