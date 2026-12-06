"use client";

import { useEffect, useRef, useState } from "react";
import { getTransactionPageForCurrentOrganization, type TransactionListItem, type TransactionPageInput } from "@/features/finance/actions/queries";
import { mergeById } from "./ledger";

export type FeedFilters = Omit<TransactionPageInput, "page" | "pageSize">;

type Summary = { incomeMinor: string; expenseMinor: string; netMinor: string; transactionCount: number; missingReceiptCount: number };

type Loaded = {
  key: string;
  revision: number;
  pages: number;
  items: TransactionListItem[];
  totalCount: number;
  summary: Summary;
  wallets: Array<{ id: string; name: string }>;
};

/**
 * Bookings in steps: the first page at once, older ones on request. A new revision reloads
 * everything already shown, so the list stays where the reader is.
 */
export function useTransactionFeed(filters: FeedFilters, { scope, revision, pageSize = 25 }: { scope: string; revision: number; pageSize?: number }) {
  const key = JSON.stringify([scope, filters]);
  const [wanted, setWanted] = useState({ key, pages: 1 });
  const pages = wanted.key === key ? wanted.pages : 1;
  const [attempt, setAttempt] = useState(0);
  const version = revision + attempt;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState("");
  const last = useRef<Loaded | null>(null);
  const request = `${key}|${version}|${pages}`;

  useEffect(() => {
    let active = true;
    const [, input] = JSON.parse(key) as [string, FeedFilters];
    const previous = last.current;
    const append = previous && previous.key === key && previous.revision === version && previous.pages < pages ? previous : null;
    const first = append ? append.pages + 1 : 1;
    const numbers = Array.from({ length: pages - first + 1 }, (_, index) => first + index);

    Promise.all(numbers.map((page) => getTransactionPageForCurrentOrganization({ ...input, page, pageSize })))
      .then((results) => {
        if (!active) return;
        const good = results.flatMap((result) => (result.ok ? [result] : []));
        const newest = good.at(-1);
        if (!newest || good.length !== results.length) {
          setFailed(`${key}|${version}|${pages}`);
          return;
        }
        const next: Loaded = {
          key,
          revision: version,
          pages,
          items: mergeById([append?.items ?? [], ...good.map((result) => result.items)]),
          totalCount: newest.totalCount,
          summary: newest.summary,
          wallets: newest.wallets,
        };
        last.current = next;
        setLoaded(next);
        setFailed("");
      })
      .catch(() => {
        if (active) setFailed(`${key}|${version}|${pages}`);
      });
    return () => { active = false; };
  }, [key, version, pages, pageSize]);

  const error = failed === request;
  const current = loaded?.key === key && loaded.revision === version && loaded.pages === pages;
  const hasMore = Boolean(loaded && loaded.key === key && loaded.pages * pageSize < loaded.totalCount);
  const loadingMore = Boolean(loaded && loaded.key === key && loaded.pages < pages) && !error;

  return {
    items: loaded?.items ?? [],
    totalCount: loaded?.totalCount ?? 0,
    summary: loaded?.summary ?? null,
    wallets: loaded?.wallets ?? [],
    /** Nothing has arrived yet. */
    loading: !loaded && !error,
    /** Older results are on screen while newer ones are on the way. */
    refreshing: Boolean(loaded) && !current && !loadingMore && !error,
    loadingMore,
    error,
    hasMore,
    loadMore: () => { if (loaded && loaded.key === key) setWanted({ key, pages: loaded.pages + 1 }); },
    retry: () => setAttempt((value) => value + 1),
  };
}
