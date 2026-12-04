import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSupabaseEnv } from "@/lib/supabase/env";

const resetSchema = z.object({
  password: z.string().min(1, "Password is required"),
  confirmationText: z.literal("RESET DATABASE"),
  scope: z.enum(["transactions_and_inventory", "full_factory_reset"]),
});

async function runFallbackReset(
  admin: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  scope: "transactions_and_inventory" | "full_factory_reset",
  userId: string
) {
  const tablesInOrder = [
    "return_items",
    "returns",
    "customer_payments",
    "sale_payments",
    "sale_items",
    "sales",
    "decant_production_items",
    "decant_production",
    "decant_products",
    "packaging_movements",
    "inventory_movements",
    "bottle_inventory",
    "inventory_batches",
    "stock_adjustments",
    "supplier_payments",
    "purchase_items",
    "purchases",
    "purchase_order_items",
    "purchase_orders",
    "expenses",
  ];

  const ALL_UUID_MATCH = "00000000-0000-0000-0000-000000000000";

  for (const table of tablesInOrder) {
    const { error } = await admin.from(table).delete().neq("id", ALL_UUID_MATCH);
    if (error) throw new Error(`Failed clearing ${table}: ${error.message}`);
  }

  if (scope === "full_factory_reset") {
    const catalogTables = [
      "decant_packaging_rules",
      "packaging_inventory",
      "packaging_products",
      "inventory_balances",
      "product_variants",
      "products",
      "customers",
      "suppliers",
      "brands",
      "categories",
      "audit_logs",
    ];
    for (const table of catalogTables) {
      const col =
        table === "packaging_inventory"
          ? "packaging_product_id"
          : table === "inventory_balances"
            ? "product_id"
            : "id";
      const { error } = await admin.from(table).delete().neq(col, ALL_UUID_MATCH);
      if (error) throw new Error(`Failed clearing ${table}: ${error.message}`);
    }
  } else {
    const now = new Date().toISOString();
    const { error: balErr } = await admin
      .from("inventory_balances")
      .update({
        sealed_bottles: 0,
        open_bottles: 0,
        open_bottle_ml: 0,
        avg_cost_per_ml: 0,
        unit_qty: 0,
        avg_unit_cost: 0,
        updated_at: now,
      })
      .neq("product_id", ALL_UUID_MATCH);
    if (balErr) throw new Error(`Failed resetting inventory_balances: ${balErr.message}`);

    const { error: pkgErr } = await admin
      .from("packaging_inventory")
      .update({ qty_on_hand: 0, updated_at: now })
      .neq("packaging_product_id", ALL_UUID_MATCH);
    if (pkgErr) throw new Error(`Failed resetting packaging_inventory: ${pkgErr.message}`);

    const { error: supErr } = await admin
      .from("suppliers")
      .update({ opening_balance: 0, current_balance: 0, updated_at: now })
      .neq("id", ALL_UUID_MATCH);
    if (supErr) throw new Error(`Failed resetting suppliers: ${supErr.message}`);

    const { error: custErr } = await admin
      .from("customers")
      .update({ outstanding_balance: 0, store_credit: 0, loyalty_points: 0, updated_at: now })
      .neq("id", ALL_UUID_MATCH);
    if (custErr) throw new Error(`Failed resetting customers: ${custErr.message}`);
  }

  await admin.from("audit_logs").insert({
    user_id: userId,
    action: "database_reset",
    module: "settings",
    record_id: scope,
    new_value: { scope, mode: "fallback", reset_at: new Date().toISOString() },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("settings.manage");
  if (!auth.ok) return auth.response;

  if (auth.user.role_code !== "admin") {
    return NextResponse.json(
      { error: "Forbidden: only an Admin can reset the database." },
      { status: 403 }
    );
  }

  const body = await req.json();
  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Please enter your password, select a reset scope, and type RESET DATABASE exactly to confirm.",
      },
      { status: 400 }
    );
  }

  const { url, anonKey, isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  // Verify the admin's password server-side using an ephemeral non-persisting auth client
  const verifier = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: authErr } = await verifier.auth.signInWithPassword({
    email: auth.user.email,
    password: parsed.data.password,
  });

  if (authErr) {
    return NextResponse.json(
      { error: "Incorrect password. Database reset aborted." },
      { status: 401 }
    );
  }

  const admin = createAdminSupabaseClient();
  const db = admin ?? auth.supabase;

  const { error: rpcError } = await db.rpc("fn_reset_database", {
    p_scope: parsed.data.scope,
    p_user_id: auth.user.id,
  });

  if (rpcError) {
    const missingRpc =
      rpcError.message.includes("fn_reset_database") ||
      rpcError.code === "PGRST202" ||
      rpcError.code === "42883";

    if (missingRpc && admin) {
      try {
        await runFallbackReset(admin, parsed.data.scope, auth.user.id);
      } catch (fallbackErr) {
        return NextResponse.json(
          {
            error:
              fallbackErr instanceof Error ? fallbackErr.message : "Database reset failed.",
          },
          { status: 500 }
        );
      }
    } else {
      return NextResponse.json({ error: rpcError.message }, { status: 400 });
    }
  }

  return NextResponse.json({
    ok: true,
    scope: parsed.data.scope,
    message:
      parsed.data.scope === "full_factory_reset"
        ? "Full database reset completed. Users, roles, and settings preserved."
        : "All sales, purchases, decant runs, expenses, and stock balances have been reset.",
  });
}
