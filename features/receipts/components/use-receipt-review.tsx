"use client";

import { useRef, useState } from "react";
import { createReceiptDownloadUrl, reviewReceipt } from "@/features/receipts/actions/receipts";
import { ReceiptReviewDialog, type ReceiptReviewDecision, type ReceiptReviewDialogReceipt } from "./ReceiptReviewDialog";

export type ReviewSubject = ReceiptReviewDialogReceipt & { id: string };

type Session = { subjects: ReviewSubject[]; index: number; queued: boolean };

export function reviewedStatus(decision: ReceiptReviewDecision) {
  return decision === "approved" ? "Geprüft" : decision === "rejected" ? "Ungültig" : "Zu prüfen";
}

/**
 * Opens one receipt, or a queue of them that moves on after each decision. Both Belege and
 * Transaktionen review receipts through this.
 */
export function useReceiptReview({ canReview, onReviewed, onQueueDone }: {
  canReview: boolean;
  onReviewed: (receiptId: string, decision: ReceiptReviewDecision) => void;
  onQueueDone?: (decided: number) => void;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  /* Only the answer for the receipt on screen may fill the preview. */
  const wanted = useRef("");
  const decided = useRef(0);

  async function load(id: string) {
    wanted.current = id;
    setUrl(null);
    setPreviewError("");
    setError("");
    setLoading(true);
    try {
      const result = await createReceiptDownloadUrl(id);
      if (wanted.current !== id) return;
      if (result.success) setUrl(result.data.url);
      else setPreviewError(result.error.message);
    } catch {
      if (wanted.current === id) setPreviewError("Die Vorschau konnte nicht geladen werden.");
    }
    if (wanted.current === id) setLoading(false);
  }

  function start(subjects: ReviewSubject[], queued: boolean) {
    if (!subjects.length) return;
    decided.current = 0;
    setSession({ subjects, index: 0, queued });
    void load(subjects[0].id);
  }

  function close() {
    wanted.current = "";
    setSession(null);
  }

  function advance(current: Session) {
    const next = current.index + 1;
    if (next >= current.subjects.length) {
      close();
      onQueueDone?.(decided.current);
      return;
    }
    setSession({ ...current, index: next });
    void load(current.subjects[next].id);
  }

  async function decide(decision: ReceiptReviewDecision) {
    if (!session || saving) return;
    const subject = session.subjects[session.index];
    setSaving(true);
    setError("");
    try {
      const result = await reviewReceipt({ receiptId: subject.id, status: decision });
      if (!result.success) {
        setError(result.error.code === "FOUR_EYES_REQUIRED" ? "Dieser Beleg muss von einer zweiten Person geprüft werden." : result.error.message);
        return;
      }
      decided.current += 1;
      onReviewed(subject.id, decision);
      if (session.queued) advance(session);
      else close();
    } catch {
      setError("Die Prüfung wurde nicht bestätigt. Lade die Seite neu und prüfe den Status.");
    } finally {
      setSaving(false);
    }
  }

  const subject = session?.subjects[session.index];
  const dialog = session && subject ? (
    <ReceiptReviewDialog
      receipt={subject}
      previewUrl={url}
      previewLoading={loading}
      previewError={previewError}
      saving={saving}
      error={error}
      canReview={canReview}
      queue={session.queued ? { position: session.index + 1, total: session.subjects.length, onSkip: () => advance(session) } : undefined}
      onClose={close}
      onDecision={(decision) => { void decide(decision); }}
    />
  ) : null;

  return { dialog, open: (item: ReviewSubject) => start([item], false), startQueue: (items: ReviewSubject[]) => start(items, true) };
}
