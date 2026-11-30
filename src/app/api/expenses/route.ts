import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const expenseSchema = z.object({
  expense_date: z.string().optional(),
  category_id: z.string().uuid(),
  description: z.string().min(2),
  amount: z.coerce.number().positive(),
  payment_method_id: z.string().uuid().optional().nullable(),
  supplier_id: z.string().uuid().optional().nullable(),
  reference_number: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export async function GET() {
  const auth = await requireStaffApi("expenses.manage");
  if (!auth.ok) return auth.response;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const [expRes, catRes, methodsRes, supRes] = await Promise.all([
    db
      .from("expenses")
      .select("*, expense_categories(name), payment_methods(name), suppliers(name)")
      .order("expense_date", { ascending: false })
      .limit(200),
    db.from("expense_categories").select("*").eq("is_active", true).order("name"),
    db.from("payment_methods").select("id, name").eq("is_active", true).order("sort_order"),
    db.from("suppliers").select("id, name").eq("is_active", true).order("name"),
  ]);

  return NextResponse.json({
    expenses: expRes.data ?? [],
    categories: catRes.data ?? [],
    paymentMethods: methodsRes.data ?? [],
    suppliers: supRes.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("expenses.manage");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = expenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid expense input" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const expNum = `EXP-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random()
    .toString(36)
    .slice(2, 7)
    .toUpperCase()}`;

  const { data, error } = await db
    .from("expenses")
    .insert({
      expense_number: expNum,
      ...parsed.data,
      payment_method_id: parsed.data.payment_method_id || null,
      supplier_id: parsed.data.supplier_id || null,
      created_by: auth.user.id,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await db.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "expense_created",
    module: "expenses",
    record_id: data.id,
    new_value: data,
  });

  return NextResponse.json({ expense: data }, { status: 201 });
}
