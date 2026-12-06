import "server-only";

import { getRequestContext, getRequestSupabase } from "@/lib/auth/request-cache";

/**
 * The viewer's own name as the Prüfung lists show it (the lists carry names, not ids), so "Nur ich" can match.
 * Reads only the viewer's own profile row. Undefined when it cannot be read: the filter is then not offered.
 * Two people with exactly the same name cannot be told apart by it.
 */
export async function getAuditViewerName(): Promise<string | undefined> {
  try {
    const context = await getRequestContext();
    const supabase = await getRequestSupabase();
    const { data, error } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("clerk_user_id", context.clerkUserId)
      .maybeSingle();
    if (error) return undefined;
    const name = data?.display_name?.trim();
    return name || undefined;
  } catch {
    return undefined;
  }
}
