import { createClient } from "@/lib/supabase/server";
import { getIsAdmin } from "@/lib/auth/capabilities";

export async function getApiAdmin() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  if (!data.user) {
    return { supabase, user: null, isAdmin: false };
  }

  return {
    supabase,
    user: data.user,
    isAdmin: await getIsAdmin(supabase),
  };
}
