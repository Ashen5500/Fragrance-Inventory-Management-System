import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const supplierSchema = z.object({
  code: z.string().min(2),
  name: z.string().min(2),
  company: z.string().optional().nullable(),
  contact_person: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  payment_terms: z.string().optional().nullable(),
  credit_limit: z.coerce.number().min(0).default(0),
  opening_balance: z.coerce.number().default(0),
  notes: z.string().optional().nullable(),
});

export async function GET() {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const { data, error } = await db
    .from("suppliers")
    .select("*")
    .order("name");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ suppliers: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("purchase.create");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = supplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid supplier details" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const { data, error } = await db
    .from("suppliers")
    .insert({
      ...parsed.data,
      current_balance: parsed.data.opening_balance,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await db.from("audit_logs").insert({
    user_id: auth.user.id,
    action: "supplier_created",
    module: "suppliers",
    record_id: data.id,
    new_value: data,
  });

  return NextResponse.json({ supplier: data }, { status: 201 });
}
