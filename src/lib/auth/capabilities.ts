import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export async function getIsAdmin(supabase: SupabaseClient<Database>) {
  const { data, error } = await supabase.rpc("is_current_user_admin");

  if (error) {
    return false;
  }

  return data === true;
}
