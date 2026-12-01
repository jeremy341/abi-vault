"use client";

import { Plus, ReceiptText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card, DateMark, EmptyState, Hero, List, Page, Row, Status, Tabs } from "@/components/kit";
import type { ReimbursementRequest } from "@/features/reimbursements/schemas/types";
import { RequestDialog } from "./RequestDialog";
import { SubmitDialog } from "./SubmitDialog";
import { euro, statusLabel } from "./format";

type Filter = "all" | ReimbursementRequest["status"];

export function ReimbursementsPage({ requests, canReview }: { requests: ReimbursementRequest[]; canReview: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [dialog, setDialog] = useState<{ kind: "submit" } | { kind: "detail"; id: string } | null>(null);
  const [notice, setNotice] = useState("");
  const pending = requests.filter((request) => request.status === "pending" || request.status === "needs_correction");
  const completed = requests.filter((request) => request.status === "completed");
  const sum = (items: ReimbursementRequest[]) => euro(items.reduce((total, request) => total + request.amountCents, 0));
  const visible = filter === "all" ? requests : filter === "pending" ? pending : completed;
  const selected = dialog?.kind === "detail" ? requests.find((request) => request.id === dialog.id) : null;

  function finished(message: string) {
    setDialog(null);
    setNotice(message);
    setFilter("all");
    router.refresh();
  }

  return (
    <Page title="Erstattungen"
      description={canReview ? "Prüfe die Auslagen deiner Stufe und halte fest, wer sein Geld zurückbekommen hat." : "Reiche privat bezahlte Ausgaben ein und sieh nach, ob du dein Geld zurückbekommen hast."}
      actions={<Button variant="primary" onClick={() => { setNotice(""); setDialog({ kind: "submit" }); }}><Plus aria-hidden="true" />Auslage einreichen</Button>}>
      {notice && <Alert tone="success">{notice}</Alert>}
      {requests.length > 0 && <Hero label={canReview ? "Noch zu erstatten" : "Deine offenen Auslagen"} value={sum(pending)}
        facts={[{ label: "Offene Anträge", value: pending.length }, { label: "Bereits erstattet", value: sum(completed) }]} />}
      <Card title={canReview ? "Anträge der Stufe" : "Deine Anträge"} count={requests.length} flush
        actions={requests.length > 0 && <Tabs<Filter> label="Anträge nach Status filtern" value={filter} onChange={setFilter}
          items={[{ value: "all", label: "Alle" }, { value: "pending", label: "Offen" }, { value: "completed", label: "Erstattet" }]} />}>
        {visible.length ? <List>
          {visible.map((request) => <Row key={request.id} leading={<DateMark date={new Date(request.submittedAt)} />}
            title={request.note} subtitle={canReview ? (request.submittedByName || (request.isOwn ? "Du" : "Mitglied")) : "Von dir eingereicht"}
            trailing={<span className="reimb-amount-status"><b>{euro(request.amountCents)}</b>
              <Status tone={["pending", "needs_correction"].includes(request.status) ? "warning" : "neutral"}>{statusLabel[request.status]}</Status></span>}
            onClick={() => { setNotice(""); setDialog({ kind: "detail", id: request.id }); }} />)}
        </List> : <EmptyState icon={<ReceiptText />}
          title={requests.length === 0 ? "Noch keine Auslagen eingereicht" : filter === "pending" ? "Keine offenen Anträge" : "Noch keine erstatteten Anträge"}
          description={requests.length === 0 ? "Du hast etwas für die Stufe bezahlt? Reiche den Beleg mit Betrag und Verwendungszweck ein." : undefined} />}
      </Card>
      {dialog?.kind === "submit" && <SubmitDialog onClose={() => setDialog(null)} onSuccess={() => finished("Dein Antrag wurde eingereicht.")} />}
      {selected && <RequestDialog key={`${selected.id}:${selected.revision}`} request={selected} canReview={canReview} onClose={() => setDialog(null)} onSuccess={finished} />}
    </Page>
  );
}
