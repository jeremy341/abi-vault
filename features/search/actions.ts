"use server";

import type { FinancePermission } from "@/features/auth/permissions";
import { requirePermission, requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { getRequestSupabase } from "@/lib/auth/request-cache";
import { groupSearchHits, literalSearchFilter, normalizeSearchInput, SEARCH_LIMIT, type SearchHit, type SearchResponse } from "./results";

type Filter = ReturnType<typeof literalSearchFilter>;

async function ifAllowed<T>(check: () => Promise<T>): Promise<T | null> {
  try {
    return await check();
  } catch (error) {
    if (error instanceof Error && "code" in error &&
        ["FORBIDDEN", "UNAUTHENTICATED", "ORGANIZATION_REQUIRED"].includes(String(error.code))) return null;
    throw error;
  }
}

function financeAccess(permission: FinancePermission) {
  return ifAllowed(() => requirePermission(permission));
}

const sponsoringAccess = () => ifAllowed(() => requireWorkspacePermission("sponsoring:view"));

/* A joined row comes back as one object or as a one-item list, depending on the relation. */
function first<T>(value: T | T[] | null | undefined): T | undefined {
  return Array.isArray(value) ? value[0] : value ?? undefined;
}

function rows<T>(result: { data: T[] | null; error: unknown }): T[] {
  if (result.error) throw new Error("Search source failed");
  return result.data ?? [];
}

function bookingAmount(amount: string, type: string) {
  return type === "expense" ? "-" + amount : amount;
}

async function bookings(query: string, filter: Filter): Promise<SearchHit[]> {
  const staff = await financeAccess("viewOperationalTransactions");
  const access = staff ?? await financeAccess("viewTransparency");
  if (!access) return [];
  const supabase = await getRequestSupabase();
  const href = "/dashboard/transactions?suche=" + encodeURIComponent(query);

  if (!staff) {
    // The view scopes itself to the authenticated organization and public ledger rows.
    const result = await supabase.from("transparency_transactions")
      .select("transaction_id, public_title, public_type, public_date, amount_minor::text")
      .filter("public_title", ...filter)
      .order("public_date", { ascending: false, nullsFirst: false }).order("transaction_id")
      .limit(SEARCH_LIMIT);
    return rows(result).map((row) => ({
      id: row.transaction_id, kind: "booking", label: row.public_title, href,
      date: row.public_date ?? undefined, amountMinor: bookingAmount(row.amount_minor, row.public_type),
    }));
  }

  // The same rules as the Buchungen list: posted bookings on an active cash wallet, reversals left out.
  const wallets = rows(await supabase.from("wallets").select("id")
    .eq("organization_id", access.organizationId).eq("type", "cash").eq("status", "active"));
  if (!wallets.length) return [];
  const walletIds = wallets.map((wallet) => `"${wallet.id}"`).join(",");
  const result = await supabase.from("transactions")
    .select("id, title, type, booked_at, amount_minor::text")
    .eq("organization_id", access.organizationId)
    .eq("status", "posted").is("deleted_at", null).is("superseded_at", null)
    .or("correction_role.is.null,correction_role.neq.reversal")
    .or(`from_wallet_id.in.(${walletIds}),to_wallet_id.in.(${walletIds})`)
    .filter("title", ...filter)
    .order("booked_at", { ascending: false, nullsFirst: false }).order("id")
    .limit(SEARCH_LIMIT);
  return rows(result).map((row) => ({
    id: row.id, kind: "booking", label: row.title, href,
    date: row.booked_at ?? undefined, amountMinor: bookingAmount(row.amount_minor, row.type),
  }));
}

async function receipts(query: string, filter: Filter): Promise<SearchHit[]> {
  const access = await financeAccess("viewReceipts");
  if (!access) return [];
  const supabase = await getRequestSupabase();
  const href = "/dashboard/receipts?suche=" + encodeURIComponent(query);

  const [byFilename, byBooking] = await Promise.all([
    supabase.from("receipts").select("id, file_name, booking:transactions!receipts_transaction_id_fkey(title)")
      .eq("organization_id", access.organizationId).is("archived_at", null)
      .filter("file_name", ...filter).order("created_at", { ascending: false }).order("id").limit(SEARCH_LIMIT),
    supabase.from("receipts").select("id, file_name, booking:transactions!receipts_transaction_id_fkey!inner(title)")
      .eq("organization_id", access.organizationId).is("archived_at", null)
      .filter("booking.title", ...filter).order("created_at", { ascending: false }).order("id").limit(SEARCH_LIMIT),
  ]);
  return [...rows(byFilename), ...rows(byBooking)].map((row) => ({
    id: row.id, kind: "receipt", label: row.file_name, detail: first(row.booking)?.title, href,
  }));
}

const companyHref = (id: string) => "/dashboard/w/sponsoring/companies?firma=" + encodeURIComponent(id);

async function companies(filter: Filter): Promise<SearchHit[]> {
  const access = await sponsoringAccess();
  if (!access) return [];
  const supabase = await getRequestSupabase();
  const result = await supabase.from("sponsor_companies").select("id, name")
    .eq("organization_id", access.organizationId).is("archived_at", null)
    .filter("name", ...filter).order("name").order("id").limit(SEARCH_LIMIT);
  return rows(result).map((row) => ({
    id: row.id, kind: "company", label: row.name, href: companyHref(row.id),
  }));
}

async function contacts(filter: Filter): Promise<SearchHit[]> {
  const access = await sponsoringAccess();
  if (!access) return [];
  const supabase = await getRequestSupabase();
  const result = await supabase.from("sponsor_contacts").select("id, company_id, name, company:sponsor_companies!inner(name)")
    .eq("organization_id", access.organizationId).is("company.archived_at", null)
    .filter("name", ...filter).order("name").order("id").limit(SEARCH_LIMIT);
  return rows(result).map((row) => ({
    id: row.id, kind: "contact", label: row.name, detail: first(row.company)?.name, href: companyHref(row.company_id),
  }));
}

async function goals(filter: Filter): Promise<SearchHit[]> {
  const access = await financeAccess("viewGoals");
  if (!access) return [];
  const supabase = await getRequestSupabase();
  const result = access.role === "student"
    ? await supabase.from("transparency_goal_progress").select("id, title")
      .eq("organization_id", access.organizationId).filter("title", ...filter)
      .order("title").order("id").limit(SEARCH_LIMIT)
    : await supabase.from("fundraising_goals").select("id, title")
      .eq("organization_id", access.organizationId).neq("status", "archived").filter("title", ...filter)
      .order("title").order("id").limit(SEARCH_LIMIT);
  return rows(result).map((row) => ({
    id: row.id, kind: "goal", label: row.title, href: "/dashboard/goals",
  }));
}

async function people(filter: Filter): Promise<SearchHit[]> {
  const access = await financeAccess("viewMembers");
  if (!access) return [];
  const supabase = await getRequestSupabase();
  const result = await supabase.from("committee_memberships").select("id, profile:profiles!inner(display_name)")
    .eq("organization_id", access.organizationId).eq("status", "active")
    .filter("profile.display_name", ...filter).order("id").limit(SEARCH_LIMIT);
  return rows(result).map((row) => ({
    id: row.id, kind: "person", label: first(row.profile)?.display_name ?? "", href: "/dashboard/people",
  }));
}

export async function searchEverything(input: string): Promise<SearchResponse> {
  const query = normalizeSearchInput(input);
  if (!query) return { groups: [], failed: false };
  const filter = literalSearchFilter(query);
  const hits = await Promise.allSettled([
    bookings(query, filter), receipts(query, filter), companies(filter), contacts(filter), goals(filter), people(filter),
  ]);
  return {
    groups: groupSearchHits(hits.flatMap((source) => source.status === "fulfilled" ? source.value : []), query),
    failed: hits.some((source) => source.status === "rejected"),
  };
}
