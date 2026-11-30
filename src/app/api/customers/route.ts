import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const customerSchema = z.object({
  code: z.string().optional(),
  name: z.string().min(2),
  phone: z.string().optional().nullable(),
  whatsapp_number: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  birthday: z.string().optional().nullable(),
  customer_type: z.enum(["retail", "wholesale", "corporate", "vip"]).default("retail"),
  credit_limit: z.coerce.number().min(0).default(0),
  notes: z.string().optional().nullable(),
});

export async function GET() {
  const auth = await requireStaffApi();
  if (!auth.ok) return auth.response;
  const db = createAdminSupabaseClient() ?? auth.supabase;

  const { data, error } = await db
    .from("customers")
    .select("*")
    .order("name");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ customers: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("pos.sell");
  if (!auth.ok) return auth.response;

  const body = await req.json();
  const parsed = customerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid customer input" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const code =
    parsed.data.code?.trim() ||
    `CUST-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

  const { data, error } = await db
    .from("customers")
    .insert({
      ...parsed.data,
      code,
      birthday: parsed.data.birthday || null,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ customer: data }, { status: 201 });
}
