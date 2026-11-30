import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

export function createAdminSupabaseClient() {
  const { url, serviceRoleKey, isConfigured, hasServiceRole } = getSupabaseEnv();
  if (!isConfigured || !hasServiceRole) {
    return null;
  }
  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
