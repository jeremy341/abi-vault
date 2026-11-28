"use client";

import { Alert, Button } from "@/components/kit";

export function GoalMoneyRetryAlert({ message, loading, onRetry }: {
  message: string;
  loading: boolean;
  onRetry: () => void;
}) {
  return (
    <Alert
      tone="danger"
      action={(
        <Button type="button" size="sm" variant="secondary" onClick={onRetry} disabled={loading} aria-busy={loading}>
          {loading ? "Wird geladen …" : "Erneut versuchen"}
        </Button>
      )}
    >
      {message}
    </Alert>
  );
}
