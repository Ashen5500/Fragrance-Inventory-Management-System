import { redirect } from "next/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getCurrentStaffUser } from "@/lib/auth";
import LoginClient from "@/components/auth/login-client";

export default async function LoginPage() {
  const { isConfigured } = getSupabaseEnv();
  let authIssue: string | null = null;

  if (isConfigured) {
    const user = await getCurrentStaffUser();
    if (user) {
      redirect("/dashboard");
    }

    const supabase = await createServerSupabaseClient();
    const authRes = supabase ? await supabase.auth.getUser() : null;
    if (authRes?.data?.user) {
      const db = createAdminSupabaseClient() ?? supabase;
      const { error } = await db!
        .from("users")
        .select("id, is_active")
        .eq("id", authRes.data.user.id)
        .maybeSingle();

      authIssue = error
        ? `Signed in as ${authRes.data.user.email}, but database access failed (${error.message}). Run supabase/migrations/0004_grants_and_policies.sql in Supabase SQL Editor.`
        : `Signed in as ${authRes.data.user.email}, but no active profile row exists in public.users for UUID ${authRes.data.user.id}.`;
    }
  }

  return <LoginClient supabaseConfigured={isConfigured} authIssue={authIssue} />;
}
