"use server";

import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  addContributionDueSchema,
  archiveContributionPlanSchema,
  createContributionPlanSchema,
  reduceContributionDueSchema,
  recordContributionPaymentSchema,
  voidContributionPaymentSchema,
  waiveContributionDueSchema,
} from "@/features/contributions/schemas/inputs";
import type { ContributionStatus } from "@/features/contributions/status";

export type { ContributionStatus } from "@/features/contributions/status";

export type ContributionPlan = {
  id: string;
  title: string;
  description: string | null;
  amountMinor: number;
  dueOn: string;
  createdAt: string;
};

export type ContributionDue = {
  dueId: string;
  planId: string;
  planTitle: string;
  planDescription: string | null;
  planAmountMinor: number;
  clerkUserId: string;
  personName: string;
  dueAmountMinor: number;
  dueOn: string;
  waivedReason: string | null;
  paidAmountMinor: number;
  openAmountMinor: number;
  status: ContributionStatus;
};

export type ContributionPayment = {
  id: string;
  dueId: string;
  amountMinor: number;
  paidOn: string;
  method: "cash" | "transfer" | "other";
  note: string | null;
  recordedBy: string;
  createdAt: string;
  voidedAt: string | null;
  voidedBy: string | null;
  voidReason: string | null;
  booking?: { linkId: string; title: string } | null;
};

export type ContributionData = {
  plans: ContributionPlan[];
  dues: ContributionDue[];
  payments: ContributionPayment[];
};

export type ContributionMember = {
  clerkUserId: string;
  displayName: string;
  role: "admin" | "supervisor" | "student";
};

type PlanRow = {
  id: string;
  title: string;
  description: string | null;
  amount_minor: number | string;
  due_on: string;
  created_at: string;
};

type StatusRow = {
  due_id: string;
  plan_id: string;
  plan_title: string;
  plan_description: string | null;
  plan_amount_minor: number | string;
  clerk_user_id: string;
  person_name: string;
  due_amount_minor: number | string;
  due_on: string;
  waived_reason: string | null;
  paid_amount_minor: number | string;
  open_amount_minor: number | string;
  status: string;
};

type PaymentRow = {
  id: string;
  due_id: string;
  amount_minor: number | string;
  paid_on: string;
  method: string;
  note: string | null;
  recorded_by: string;
  created_at: string;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
  contribution_booking_links?: { id: string; released_at: string | null; transactions: { title: string } | null }[];
};

type MemberRow = {
  clerk_user_id: string;
  display_name: string;
  role: string;
};

const STATUS_VALUES = ["offen", "teilweise", "bezahlt", "überfällig", "erlassen"] as const;
const PAYMENT_METHODS = ["cash", "transfer", "other"] as const;
const RPC_FAILURES = [
  "INVALID_PLAN",
  "PLAN_NOT_FOUND",
  "MEMBER_NOT_FOUND",
  "DUE_EXISTS",
  "DUE_NOT_FOUND",
  "DUE_WAIVED",
  "DUE_ALREADY_WAIVED",
  "DUE_HAS_ACTIVE_PAYMENTS",
  "DUE_REQUIRES_REASON",
  "DUE_AMOUNT_BELOW_PAID",
  "INVALID_DUE_AMOUNT",
  "INVALID_PAYMENT",
  "PAYMENT_NOT_FOUND",
  "PAYMENT_ALREADY_VOIDED",
  "PAYMENT_EXCEEDS_OPEN",
  "IDEMPOTENCY_CONFLICT",
  "INVALID_REASON",
  "FORBIDDEN",
] as const;

export type ContributionErrorCode =
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "DATABASE_ERROR"
  | (typeof RPC_FAILURES)[number];

function safeMinor(value: unknown) {
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}

function rpcFailure(error: { code?: string; message?: string }): ContributionErrorCode {
  if (error.code === "42501") return "FORBIDDEN";
  const name = RPC_FAILURES.find((code) => error.message?.includes(code));
  return name ?? "DATABASE_ERROR";
}

async function managerContext() {
  return requirePermission("manageContributions").catch(() => null);
}

export async function getContributionData() {
  const context = await requirePermission("viewContributions").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };

  try {
    const supabase = await createSupabaseServerClient();
    const paymentFields = "id, due_id, amount_minor, paid_on, method, note, recorded_by, created_at, voided_at, voided_by, void_reason";
    const manager = context.role === "admin" || context.role === "supervisor";
    const [planResult, statusResult, paymentResult] = await Promise.all([
      supabase
        .from("contribution_plans")
        .select("id, title, description, amount_minor, due_on, created_at")
        .eq("organization_id", context.organizationId)
        .is("archived_at", null)
        .order("due_on", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase.rpc("contribution_status", { p_organization_id: context.organizationId }),
      supabase
        .from("contribution_payments")
        .select(manager ? `${paymentFields}, contribution_booking_links(id, released_at, transactions(title))` : paymentFields)
        .eq("organization_id", context.organizationId)
        .order("paid_on", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);

    if (planResult.error || statusResult.error || paymentResult.error) {
      return { ok: false as const, error: "DATABASE_ERROR" as const };
    }

    const planRows = (planResult.data ?? []) as unknown as PlanRow[];
    const statusRows = (statusResult.data ?? []) as unknown as StatusRow[];
    const paymentRows = (paymentResult.data ?? []) as unknown as PaymentRow[];
    const plans: ContributionPlan[] = [];
    const dues: ContributionDue[] = [];
    const payments: ContributionPayment[] = [];

    for (const row of planRows) {
      const amountMinor = safeMinor(row.amount_minor);
      if (amountMinor === null) return { ok: false as const, error: "DATABASE_ERROR" as const };
      plans.push({
        id: row.id,
        title: row.title,
        description: row.description,
        amountMinor,
        dueOn: row.due_on,
        createdAt: row.created_at,
      });
    }

    for (const row of statusRows) {
      const planAmountMinor = safeMinor(row.plan_amount_minor);
      const dueAmountMinor = safeMinor(row.due_amount_minor);
      const paidAmountMinor = safeMinor(row.paid_amount_minor);
      const openAmountMinor = safeMinor(row.open_amount_minor);
      const status = STATUS_VALUES.find((value) => value === row.status);
      if (planAmountMinor === null || dueAmountMinor === null || paidAmountMinor === null || openAmountMinor === null || !status) {
        return { ok: false as const, error: "DATABASE_ERROR" as const };
      }
      dues.push({
        dueId: row.due_id,
        planId: row.plan_id,
        planTitle: row.plan_title,
        planDescription: row.plan_description,
        planAmountMinor,
        clerkUserId: row.clerk_user_id,
        personName: row.person_name,
        dueAmountMinor,
        dueOn: row.due_on,
        waivedReason: row.waived_reason,
        paidAmountMinor,
        openAmountMinor,
        status,
      });
    }

    for (const row of paymentRows) {
      const amountMinor = safeMinor(row.amount_minor);
      const method = PAYMENT_METHODS.find((value) => value === row.method);
      if (amountMinor === null || amountMinor <= 0 || !method) {
        return { ok: false as const, error: "DATABASE_ERROR" as const };
      }
      const link = row.contribution_booking_links?.find((item) => item.released_at === null);
      payments.push({
        ...(manager ? { booking: link ? { linkId: link.id, title: link.transactions?.title ?? "Buchung" } : null } : {}),
        id: row.id,
        dueId: row.due_id,
        amountMinor,
        paidOn: row.paid_on,
        method,
        note: row.note,
        recordedBy: row.recorded_by,
        createdAt: row.created_at,
        voidedAt: row.voided_at,
        voidedBy: row.voided_by,
        voidReason: row.void_reason,
      });
    }

    return { ok: true as const, plans, dues, payments };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function listContributionMembers() {
  const context = await managerContext();
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_contribution_members", { p_organization_id: context.organizationId });
    if (error) return { ok: false as const, error: rpcFailure(error) };
    const rows = (data ?? []) as unknown as MemberRow[];
    return {
      ok: true as const,
      members: rows.map((row) => ({
        clerkUserId: row.clerk_user_id,
        displayName: row.display_name,
        role: row.role as ContributionMember["role"],
      })),
    };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function createContributionPlan(input: unknown) {
  const context = await managerContext();
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  const parsed = createContributionPlanSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_contribution_plan", {
      p_organization_id: context.organizationId,
      p_title: parsed.data.title,
      p_description: parsed.data.description || null,
      p_amount_minor: parsed.data.amountMinor,
      p_due_on: parsed.data.dueOn,
      p_include_all: parsed.data.includeAll,
    });
    if (error || !data) return { ok: false as const, error: error ? rpcFailure(error) : "DATABASE_ERROR" as const };
    return { ok: true as const, id: String(data) };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function addContributionDue(input: unknown) {
  const context = await managerContext();
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  const parsed = addContributionDueSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("add_contribution_due", {
      p_organization_id: context.organizationId,
      p_plan_id: parsed.data.planId,
      p_clerk_user_id: parsed.data.clerkUserId,
      p_amount_minor: parsed.data.amountMinor ?? null,
      p_waived_reason: parsed.data.waivedReason ?? null,
    });
    if (error || !data) return { ok: false as const, error: error ? rpcFailure(error) : "DATABASE_ERROR" as const };
    return { ok: true as const, id: String(data) };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function recordContributionPayment(input: unknown) {
  const context = await managerContext();
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  const parsed = recordContributionPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("record_contribution_payment", {
      p_organization_id: context.organizationId,
      p_due_id: parsed.data.dueId,
      p_amount_minor: parsed.data.amountMinor,
      p_paid_on: parsed.data.paidOn,
      p_method: parsed.data.method,
      p_note: parsed.data.note || null,
      p_idempotency_key: parsed.data.idempotencyKey,
    });
    if (error || !data) return { ok: false as const, error: error ? rpcFailure(error) : "DATABASE_ERROR" as const };
    return { ok: true as const, id: String(data) };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function voidContributionPayment(input: unknown) {
  const context = await managerContext();
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  const parsed = voidContributionPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("void_contribution_payment", {
      p_organization_id: context.organizationId,
      p_payment_id: parsed.data.paymentId,
      p_reason: parsed.data.reason,
    });
    return error ? { ok: false as const, error: rpcFailure(error) } : { ok: true as const };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function waiveContributionDue(input: unknown) {
  const context = await managerContext();
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  const parsed = waiveContributionDueSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("waive_contribution_due", {
      p_organization_id: context.organizationId,
      p_due_id: parsed.data.dueId,
      p_reason: parsed.data.reason,
    });
    return error ? { ok: false as const, error: rpcFailure(error) } : { ok: true as const };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function reduceContributionDue(input: unknown) {
  const context = await managerContext();
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  const parsed = reduceContributionDueSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("reduce_contribution_due", {
      p_organization_id: context.organizationId,
      p_due_id: parsed.data.dueId,
      p_amount_minor: parsed.data.amountMinor,
      p_reason: parsed.data.reason,
    });
    return error ? { ok: false as const, error: rpcFailure(error) } : { ok: true as const };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}

export async function archiveContributionPlan(input: unknown) {
  const context = await managerContext();
  if (!context) return { ok: false as const, error: "FORBIDDEN" as const };
  const parsed = archiveContributionPlanSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_INPUT" as const };
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("archive_contribution_plan", {
      p_organization_id: context.organizationId,
      p_plan_id: parsed.data.planId,
    });
    return error ? { ok: false as const, error: rpcFailure(error) } : { ok: true as const };
  } catch {
    return { ok: false as const, error: "DATABASE_ERROR" as const };
  }
}
