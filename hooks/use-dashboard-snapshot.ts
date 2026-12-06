"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { getFinanceOverviewSnapshot } from "@/features/finance/actions/queries";
import { getFinanceTodo, type FinanceTodoResult } from "@/features/finance/actions/todo";
import {
  cachedFinanceQuery,
  getFinanceCacheState,
  invalidateFinanceQuery,
  subscribeFinanceQuery,
} from "@/lib/finance/client-cache";

export type DashboardSnapshotResult = Awaited<ReturnType<typeof getFinanceOverviewSnapshot>>;
export type DashboardSnapshot = Extract<DashboardSnapshotResult, { ok: true }>;

export function useDashboardSnapshot(initialResult?: DashboardSnapshotResult) {
  const { userId, orgId } = useAuth();
  const scope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  const cached = getFinanceCacheState<DashboardSnapshot>("dashboard-overview-snapshot", scope);
  const initialSnapshot = initialResult?.ok ? initialResult : cached.data ?? null;
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(initialSnapshot);
  const [loading, setLoading] = useState(!initialSnapshot && !initialResult);
  const [refreshing, setRefreshing] = useState(Boolean(!initialResult && cached.data && !cached.fresh));
  const [error, setError] = useState<string | null>(initialResult && !initialResult.ok ? "Die Finanzübersicht konnte nicht geladen werden." : null);
  const [retryToken, setRetryToken] = useState(0);
  const initialResultPending = useRef(Boolean(initialResult));
  const retry = () => {
    setLoading(true);
    setError(null);
    setRetryToken((value) => value + 1);
  };
  useEffect(() => {
    let active = true;
    const applyResult = (result: DashboardSnapshotResult) => {
      if (!active) return;
      if (result.ok) {
        setSnapshot(result);
        setError(null);
      } else {
        setError("Die Finanzübersicht konnte nicht geladen werden.");
      }
    };
    const unsubscribe = subscribeFinanceQuery("dashboard-overview-snapshot", (value) => applyResult(value as DashboardSnapshotResult), scope);
    if (initialResultPending.current) {
      initialResultPending.current = false;
      return () => { active = false; unsubscribe(); };
    }
    cachedFinanceQuery("dashboard-overview-snapshot", getFinanceOverviewSnapshot, { scope }).then(applyResult).catch(() => {
      if (active) setError("Die Finanzübersicht konnte nicht geladen werden.");
    }).finally(() => {
      if (active) {
        setLoading(false);
        setRefreshing(false);
      }
    });
    return () => { active = false; unsubscribe(); };
  }, [retryToken, scope, initialResult]);
  return { snapshot, loading, refreshing, error, retry };
}

/** The open work beside the snapshot. Only the committee asks; the server render usually brings it. */
export function useFinanceTodo(initialResult: FinanceTodoResult | undefined, enabled: boolean) {
  const { userId, orgId } = useAuth();
  const scope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  const [fetched, setFetched] = useState<FinanceTodoResult | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const needsFetch = enabled && (retryToken > 0 || !initialResult?.ok);
  useEffect(() => {
    if (!needsFetch) return;
    let active = true;
    cachedFinanceQuery("finance-todo", getFinanceTodo, { scope })
      .then((result) => { if (active) setFetched(result); })
      .catch(() => { if (active) setFetched({ ok: false }); });
    return () => { active = false; };
  }, [needsFetch, retryToken, scope]);
  const result = fetched ?? (initialResult?.ok ? initialResult : null);
  const retry = () => {
    invalidateFinanceQuery("finance-todo");
    setFetched(null);
    setRetryToken((value) => value + 1);
  };
  return {
    sources: result?.ok ? result.sources : null,
    loading: enabled && !result,
    incomplete: result ? !result.ok || result.incomplete : false,
    retry,
  };
}
