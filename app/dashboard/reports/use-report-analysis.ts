"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { getReportAnalysis } from "@/features/reports/actions/analysis";
import type { ReportAnalysis } from "@/features/reports/series";
import { cachedFinanceQuery, getFinanceCacheState, invalidateFinanceQuery } from "@/lib/finance/client-cache";

type Result = Awaited<ReturnType<typeof getReportAnalysis>>;

/* Ends in "report-snapshot", so every screen that books money also drops this entry. */
const KEY = "analysis::report-snapshot";
const FAILED = "Die Berichte konnten nicht geladen werden.";

export function useReportAnalysis() {
  const { userId, orgId } = useAuth();
  const scope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  const cached = getFinanceCacheState<Result>(KEY, scope).data;
  const [analysis, setAnalysis] = useState<ReportAnalysis | null>(cached?.ok ? cached.analysis : null);
  const [loading, setLoading] = useState(!cached?.ok);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await cachedFinanceQuery(KEY, getReportAnalysis, { scope });
      if (!result.ok) {
        setError(FAILED);
        return;
      }
      setAnalysis(result.analysis);
      setError("");
    } catch {
      setError(FAILED);
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const reload = useCallback(() => {
    invalidateFinanceQuery(KEY);
    setLoading(true);
    setError("");
    void load();
  }, [load]);

  return { analysis, loading, error, reload };
}
