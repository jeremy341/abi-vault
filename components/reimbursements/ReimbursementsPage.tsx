"use client";

import { Plus, ReceiptText } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button, Card, DateMark, EmptyState, Hero, List, Page, Row, Status, Tabs } from "@/components/kit";
import { setQueryParam } from "@/features/finance/transactions/query-params";
import { initialFilter, visibleRequests, type ReimbursementFilter } from "@/features/reimbursements/schemas/list";
import type { ReimbursementRequest } from "@/features/reimbursements/schemas/types";
import { RequestDialog } from "./RequestDialog";
import { SubmitDialog } from "./SubmitDialog";
import { euro, statusLabel } from "./format";

export function ReimbursementsPage({ requests, canReview }: { requests: ReimbursementRequest[]; canReview: boolean }) {
  const router = useRouter();
  const submitRequest = useSearchParams().get("neu");
  const [filter, setFilter] = useState<ReimbursementFilter>(() => initialFilter(requests, canReview));
  const [dialog, setDialog] = useState<{ kind: "submit" } | { kind: "detail"; id: string } | null>(null);
  const [notice, setNotice] = useState("");
  const pending = requests.filter((request) => request.status === "pending" || request.status === "needs_correction");
  const completed = requests.filter((request) => request.status === "completed");
  const sum = (items: ReimbursementRequest[]) => euro(items.reduce((total, request) => total + request.amountCents, 0));
  const visible = visibleRequests(requests, filter, canReview);
  const selected = dialog?.kind === "detail" ? requests.find((request) => request.id === dialog.id) : null;

  /* `?neu=1` (quick actions) opens the form. Everyone who sees this page may file. */
  useEffect(() => {
    if (submitRequest === null) return;
    const timer = window.setTimeout(() => {
      setNotice("");
      setDialog({ kind: "submit" });
      setQueryParam("neu", null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [submitRequest]);

  function finished(message: string, next?: ReimbursementFilter) {
    setDialog(null);
    setNotice(message);
    if (next) setFilter(next);
    router.refresh();
  }

  const openSubmit = () => { setNotice(""); setDialog({ kind: "submit" }); };

  return (
    <Page title="Erstattungen"
      description={canReview ? "Prüfe die Auslagen deiner Stufe und halte fest, wer sein Geld zurückbekommen hat." : "Reiche privat bezahlte Ausgaben ein und sieh nach, ob du dein Geld zurückbekommen hast."}
      actions={<Button variant="primary" onClick={openSubmit}><Plus aria-hidden="true" />Auslage einreichen</Button>}>
      {notice && <Alert tone="success">{notice}</Alert>}
      {requests.length > 0 && <Hero label={canReview ? "Noch zu erstatten" : "Deine offenen Auslagen"} value={sum(pending)}
        facts={[{ label: "Offene Anträge", value: pending.length }, { label: "Bereits erstattet", value: sum(completed) }]} />}
      <Card title={canReview ? "Anträge der Stufe" : "Deine Anträge"} count={requests.length} flush
        actions={requests.length > 0 && <Tabs<ReimbursementFilter> label="Anträge nach Status filtern" value={filter} onChange={setFilter}
          items={[{ value: "all", label: "Alle" }, { value: "pending", label: "Offen" }, { value: "completed", label: "Erstattet" }]} />}>
        {visible.length ? <List>
          {visible.map((request) => <Row key={request.id} leading={<DateMark date={new Date(request.submittedAt)} />}
            title={request.note} subtitle={canReview ? (request.submittedByName || (request.isOwn ? "Du" : "Mitglied")) : "Von dir eingereicht"}
            trailing={<span className="reimb-amount-status"><b>{euro(request.amountCents)}</b>
              <Status tone={["pending", "needs_correction"].includes(request.status) ? "warning" : "neutral"}>{statusLabel[request.status]}</Status></span>}
            onClick={() => { setNotice(""); setDialog({ kind: "detail", id: request.id }); }} />)}
        </List> : <EmptyState icon={<ReceiptText />}
          title={requests.length === 0 ? "Noch keine Auslagen eingereicht" : filter === "pending" ? "Keine offenen Anträge" : "Noch keine erstatteten Anträge"}
          description={requests.length === 0 ? "Du hast etwas für die Stufe bezahlt? Reiche den Beleg mit Betrag und Verwendungszweck ein." : undefined}
          action={requests.length === 0 ? <Button onClick={openSubmit}>Auslage einreichen</Button> : undefined} />}
      </Card>
      {dialog?.kind === "submit" && <SubmitDialog onClose={() => setDialog(null)} onSuccess={() => finished("Dein Antrag wurde eingereicht.", "all")} />}
      {selected && <RequestDialog key={`${selected.id}:${selected.revision}`} request={selected} canReview={canReview} onClose={() => setDialog(null)} onSuccess={finished} />}
    </Page>
  );
}
