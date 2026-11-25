"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type LoadingState = {
  loading: boolean;
  refreshing?: boolean;
  knownItemCount?: number;
};

export function useDelayedLoading(loading: boolean, delay = 160) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(loading), loading ? delay : 0);
    return () => window.clearTimeout(timer);
  }, [delay, loading]);

  return loading && visible;
}

export function LoadingStatus({ loading, label = "Inhalte werden geladen…" }: { loading: boolean; label?: string }) {
  if (!loading) return null;
  return <span className="sr-only" role="status" aria-live="polite">{label}</span>;
}

/** A number or word that shimmers in place until its data arrives, without moving the layout. */
export function LoadingText({ loading, children, className }: { loading: boolean; children: ReactNode; className?: string }) {
  return (
    <span aria-hidden={loading || undefined} className={cn(loading && "ui-loading-text", className)}>
      {children}
    </span>
  );
}

export function LoadingBlock({ loading, children, className }: { loading: boolean; children?: ReactNode; className?: string }) {
  if (!loading) return <>{children}</>;
  return <div aria-hidden="true" className={cn("ui-skeleton", className)} />;
}

export function InlineLoading({ label = "Wird geladen…", className }: { label?: string; className?: string }) {
  return (
    <span className={cn("ui-inline-loading", className)} role="status">
      <span className="ui-spinner" aria-hidden="true" />
      {label}
    </span>
  );
}

export function LoadingCollection({ loading, knownItemCount = 0, children, label }: LoadingState & { emptyHeight?: string; children: ReactNode; label: string }) {
  if (!loading || knownItemCount > 0) return <>{children}</>;
  return (
    <div className="ui-skeleton-rows" role="status" aria-label={label} aria-busy="true" data-loading-collection="true">
      {[0, 1, 2].map((index) => (
        <div className="ui-skeleton-row" key={index} aria-hidden="true">
          <span className="ui-skeleton" style={{ width: "2.5rem", height: "2.5rem", flexShrink: 0 }} />
          <span style={{ display: "grid", gap: "0.375rem", flex: 1 }}>
            <span className="ui-skeleton" style={{ width: `${58 - index * 9}%` }} />
            <span className="ui-skeleton" style={{ width: `${34 - index * 4}%`, height: "0.625rem" }} />
          </span>
          <span className="ui-skeleton" style={{ width: "4.5rem", flexShrink: 0 }} />
        </div>
      ))}
    </div>
  );
}
