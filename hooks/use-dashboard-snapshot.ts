"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { getFinanceOverviewSnapshot } from "@/features/finance/actions/queries";
import {
  cachedFinanceQuery,
  getFinanceCacheState,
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
