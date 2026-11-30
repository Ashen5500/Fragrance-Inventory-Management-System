import { NextResponse } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

export async function GET() {
  const env = getSupabaseEnv();
  return NextResponse.json({
    status: "ok",
    supabaseConfigured: env.isConfigured,
    timestamp: new Date().toISOString(),
  });
}
