import "server-only";

import { cache } from "react";
import { requireClerkContext } from "@/lib/auth/session";
import { getMyRestriction } from "@/lib/auth/restriction";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** React scopes these memoized reads to one server request; authorization is never process-cached. */
export const getRequestContext = cache(requireClerkContext);
export const getRequestSupabase = cache(createSupabaseServerClient);
export const getRequestWorkspaces = cache(async (organizationId: string) => {
  const supabase = await getRequestSupabase();
  return supabase.rpc("dashboard_workspaces", { p_organization_id: organizationId });
});
export const getRequestRestriction = cache(getMyRestriction);
