"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { HelpHint } from "@/components/help/HelpHint";
import { useAuth } from "@clerk/nextjs";
import { Check, FileText, ListChecks, Search, Upload, X } from "lucide-react";
import { useAccess } from "@/components/auth/AccessProvider";
import { Alert, Button, Card, DateMark, EmptyState, Field, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Page, Row, Section, Select, SkeletonRows, Status, Tabs } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { LoadingStatus } from "@/components/ui/loading-state";
import { RowActionMenu } from "@/components/ui/row-actions";
import { listReceiptsForCurrentOrganization, type TransactionListItem } from "@/features/finance/actions/queries";
import { setQueryParam } from "@/features/finance/transactions/query-params";
import { normalizeSearchInput } from "@/features/search/results";
import { useTransactionFeed } from "@/features/finance/transactions/use-transaction-feed";
import { cachedFinanceQuery, getFinanceCacheState, invalidateFinanceQuery, subscribeFinanceQuery } from "@/lib/finance/client-cache";
import { formatEuro } from "@/lib/ledger/format";
import { groupByMonth } from "@/lib/ledger/group";
import { todayIso } from "@/lib/ui/calendar";
import { archiveReceipt } from "../actions/receipts";
import { walkthroughSummary } from "../logic/walkthrough";
import { filterReceipts, receiptStatus, receiptView, RECEIPT_PERIODS, RECEIPT_STATUSES, reviewQueue, type ReceiptPeriod, type ReceiptStatus, type ReceiptView } from "../logic/library";
import { MissingReceipts } from "./MissingReceipts";
import { ReceiptWalkthrough } from "./ReceiptWalkthrough";
import { ReceiptFormDialog, type EditableReceipt } from "./ReceiptFormDialog";
import { reviewedStatus, useReceiptReview, type ReviewSubject } from "./use-receipt-review";

const STEP = 30;

type ListResult = Awaited<ReturnType<typeof listReceiptsForCurrentOrganization>>;
type Receipt = Extract<ListResult, { ok: true }>["items"][number];

const germanDate = (value: string) => value.slice(0, 10).split("-").reverse().join(".");
const localDay = (value: string) => new Date(`${value.slice(0, 10)}T00:00:00`);
const pdfOrImage = (type: string | null | undefined) => (type === "PDF" || type === "application/pdf" ? "PDF" : "Bild");

function subjectOf(receipt: Receipt): ReviewSubject {
  return {
    id: receipt.id,
    file: receipt.file,
    type: pdfOrImage(receipt.type),
    transaction: receipt.transaction,
    date: germanDate(receipt.date),
    amount: receipt.assigned ? Number(receipt.amountMinor) / 100 : null,
    status: receiptStatus(receipt),
    needsOtherReviewer: receipt.needsOtherReviewer,
    createdByName: receipt.createdByName,
    createdAt: receipt.createdAt,
    uploadedByName: receipt.uploadedByName,
    uploadedAt: receipt.uploadedAt,
    reviewedByName: receipt.reviewedByName,
    reviewedAt: receipt.reviewedAt,
  };
}

export function ReceiptsView() {
  const { can } = useAccess();
  const mayUpload = can("uploadReceipts");
  const mayReview = can("reviewReceipts");
  const { userId, orgId } = useAuth();
  const scope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  const searchParams = useSearchParams();
  const view = receiptView(searchParams.get("ansicht"));
  const uploadRequest = searchParams.get("neu");
  const searchRequest = normalizeSearchInput(searchParams.get("suche"));

  const [initial] = useState(() => getFinanceCacheState<ListResult>("receipts", scope));
  const [items, setItems] = useState<Receipt[]>(() => (initial.data?.ok ? initial.data.items : []));
  const [loading, setLoading] = useState(!initial.data?.ok);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"Alle" | ReceiptStatus>("Alle");
  const [period, setPeriod] = useState<ReceiptPeriod>("Alle");
  const [shown, setShown] = useState(STEP);
  const [form, setForm] = useState<{ editing: EditableReceipt | null } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Receipt | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [archiveError, setArchiveError] = useState("");
  const [archiving, setArchiving] = useState(false);
  const [notice, setNotice] = useState("");
  const [walking, setWalking] = useState(false);
  const archiveKey = useRef("");

  /* Only expenses without an approved receipt, so the tab can say how many are open. */
  const missing = useTransactionFeed({ missingReceiptOnly: true }, { scope, revision });

  useEffect(() => {
    let active = true;
    const apply = (result: ListResult) => {
      if (!active) return;
      setLoadError(!result.ok);
      if (result.ok) setItems(result.items);
    };
    const unsubscribe = subscribeFinanceQuery("receipts", (value) => apply(value as ListResult), scope);
    cachedFinanceQuery("receipts", listReceiptsForCurrentOrganization, { scope })
      .then(apply)
      .catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; unsubscribe(); };
  }, [scope, revision]);

  useEffect(() => {
    if (!searchRequest) return;
    const timer = window.setTimeout(() => {
      setQuery(searchRequest);
      setStatus("Alle");
      setPeriod("Alle");
      setShown(STEP);
      setQueryParam("suche", null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [searchRequest]);

  /* `?neu=1` (quick actions) opens the upload dialog. */
  useEffect(() => {
    if (uploadRequest === null) return;
    const timer = window.setTimeout(() => {
      if (mayUpload) {
        setNotice("");
        setForm({ editing: null });
      }
      setQueryParam("neu", null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [uploadRequest, mayUpload]);

  function reload() {
    invalidateFinanceQuery("receipts", "transactions", "dashboard-snapshot", "dashboard-overview-snapshot", "report-snapshot", "report-kpis");
    setRevision((value) => value + 1);
  }

  const review = useReceiptReview({
    canReview: mayReview,
    onReviewed: (receiptId, decision) => {
      const next = decision === "approved" ? "approved" : decision === "rejected" ? "rejected" : "pending";
      setItems((current) => current.map((item) => (item.id === receiptId ? { ...item, status: next } : item)));
      setNotice(`Der Beleg steht auf „${reviewedStatus(decision)}“.`);
      reload();
    },
    onQueueDone: (decided) => setNotice(decided === 1 ? "Prüfliste durchgesehen: 1 Beleg entschieden." : `Prüfliste durchgesehen: ${decided} Belege entschieden.`),
  });

  const queue = reviewQueue(items);
  const waiting = items.filter((item) => receiptStatus(item) === "Zu prüfen").sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));
  const unassigned = items.filter((item) => receiptStatus(item) === "Ohne Zuordnung");
  const blocked = waiting.filter((item) => item.needsOtherReviewer).length;
  const filtered = filterReceipts(items, { query, status, period }, todayIso());
  const months = groupByMonth(filtered.slice(0, shown), (item) => localDay(item.date));
  const unavailable = loadError && !items.length;

  const openUpload = () => { setNotice(""); setForm({ editing: null }); };
  const openEdit = (receipt: Receipt) => { setNotice(""); setForm({ editing: { id: receipt.id, file: receipt.file, transaction: receipt.transaction, transactionId: receipt.transactionId } }); };
  const resetFilters = () => { setQuery(""); setStatus("Alle"); setPeriod("Alle"); setShown(STEP); };

  function openArchive(receipt: Receipt) {
    setArchiveTarget(receipt);
    setArchiveReason("");
    setArchiveError("");
    archiveKey.current = `archive-receipt-${receipt.id}-${crypto.randomUUID()}`;
  }

  async function confirmArchive() {
    if (!archiveTarget || archiving || !archiveReason.trim()) return;
    setArchiving(true);
    setArchiveError("");
    try {
      const result = await archiveReceipt({ receiptId: archiveTarget.id, reason: archiveReason, idempotencyKey: archiveKey.current });
      if (!result.success) return setArchiveError(result.error.message);
      setItems((current) => current.filter((item) => item.id !== archiveTarget.id));
      setNotice(`„${archiveTarget.file}“ ist archiviert.`);
      setArchiveTarget(null);
      reload();
    } catch {
      setArchiveError("Das Archivieren wurde nicht bestätigt. Prüfe die Liste, bevor du es erneut versuchst.");
    } finally {
      setArchiving(false);
    }
  }

  /* A booking in the missing list knows its receipt; the receipt list has the full record. */
  const receiptOf = (booking: TransactionListItem) => items.find((item) => item.id === booking.receiptId);

  const row = (receipt: Receipt) => {
    const state = receiptStatus(receipt);
    return (
      <Row
        key={receipt.id}
        onClick={() => review.open(subjectOf(receipt))}
        leading={<DateMark date={localDay(receipt.date)} />}
        title={receipt.assigned ? receipt.transaction : receipt.file}
        subtitle={[receipt.assigned ? receipt.file : null, receipt.uploadedByName].filter(Boolean).join(" · ")}
        trailing={
          <>
            {receipt.assigned ? <span className="ui-amount" data-tone={BigInt(receipt.amountMinor) >= BigInt(0) ? "in" : undefined}>{formatEuro(receipt.amountMinor, { sign: "always" })}</span> : null}
            {state === "Geprüft" || state === "Ohne Zuordnung"
              ? <span className="ui-label-muted">{state}</span>
              : <Status tone={state === "Ungültig" ? "danger" : "warning"}>{receipt.needsOtherReviewer && state === "Zu prüfen" ? "Zweite Person nötig" : state}</Status>}
          </>
        }
        actions={
          <RowActionMenu
            label={receipt.file}
            canEdit={receipt.canEdit}
            canDelete={receipt.canDelete}
            onEdit={() => openEdit(receipt)}
            onDelete={() => openArchive(receipt)}
            onReceipt={() => review.open(subjectOf(receipt))}
            receiptLabel={state === "Zu prüfen" && mayReview ? "Beleg prüfen" : "Beleg ansehen"}
          />
        }
      />
    );
  };

  const known = !loading && !unavailable;

  return (
    <Page
      className="ledger-page"
      title="Belege"
      description={<>{mayUpload ? "Hier liegen die Belege zu euren Buchungen. Fotografiere einen Kassenbon und hänge ihn an die passende Buchung." : "Hier liegen die Belege zu euren Buchungen."} <HelpHint topic="belege" /></>}
      aria-busy={loading}
      actions={mayUpload ? (
        <Button variant="primary" onClick={openUpload}>
          <Upload aria-hidden="true" /> Beleg hinzufügen
        </Button>
      ) : undefined}
    >
      <LoadingStatus loading={loading} label="Belege werden geladen…" />
      {loadError ? <Alert tone="danger" action={<Button size="sm" onClick={reload}>Erneut laden</Button>}>Die Belege konnten nicht geladen werden.</Alert> : null}
      {notice ? <Alert tone="success" action={<Button variant="ghost" size="sm" iconOnly aria-label="Meldung schließen" onClick={() => setNotice("")}><X aria-hidden="true" /></Button>}>{notice}</Alert> : null}

      <div className="receipts-views">
        <Tabs<ReceiptView>
          label="Ansicht"
          value={view}
          onChange={(next) => setQueryParam("ansicht", next === "alle" ? null : next)}
          items={[
            { value: "alle", label: "Alle", count: known ? items.length : undefined },
            { value: "pruefen", label: "Zu prüfen", count: known ? waiting.length : undefined },
            { value: "fehlt", label: "Fehlt", count: missing.loading || (missing.error && !missing.summary) ? undefined : missing.totalCount },
          ]}
        />
      </div>

      {view === "fehlt" ? (
        <MissingReceipts
          feed={missing}
          mayUpload={mayUpload}
          onWalkthrough={mayUpload ? () => { setNotice(""); setWalking(true); } : undefined}
          canDecide={(booking) => mayReview && !booking.needsOtherReviewer}
          onAttached={(booking) => { setNotice(`Der Beleg zu „${booking.title}“ wartet auf die Prüfung.`); reload(); }}
          onReview={(booking) => {
            const receipt = receiptOf(booking);
            if (receipt) review.open(subjectOf(receipt));
          }}
        />
      ) : loading && !items.length ? (
        <Card flush><SkeletonRows rows={4} label="Belege werden geladen…" /></Card>
      ) : unavailable ? null : view === "pruefen" ? (
        <>
          {waiting.length ? (
            <Card
              title="Wartet auf Prüfung"
              count={waiting.length}
              description={blocked ? `${blocked} davon muss eine zweite Person freigeben.` : undefined}
              actions={mayReview && queue.length ? <Button size="sm" onClick={() => { setNotice(""); review.startQueue(queue.map(subjectOf)); }}><ListChecks aria-hidden="true" /> Der Reihe nach prüfen</Button> : undefined}
              flush
              clip
            >
              <List>{waiting.map(row)}</List>
            </Card>
          ) : (
            <Card><EmptyState icon={<Check />} title="Nichts zu prüfen" description="Neue Belege zu einer Buchung erscheinen hier." /></Card>
          )}
          {unassigned.length ? (
            <Card title="Noch ohne Buchung" count={unassigned.length} description="Ordne sie zu, damit sie als Beleg zählen." flush clip>
              <List>{unassigned.map(row)}</List>
            </Card>
          ) : null}
        </>
      ) : !items.length ? (
        <Card>
          <EmptyState icon={<FileText />} title="Noch keine Belege" description="Fotografiere einen Kassenbon oder lade eine Rechnung hoch." action={mayUpload ? <Button variant="primary" onClick={openUpload}>Beleg hinzufügen</Button> : undefined} />
        </Card>
      ) : (
        <>
          <div className="receipts-toolbar">
            <label className="ui-input-wrap">
              <Search aria-hidden="true" />
              <input className="ui-input" type="search" enterKeyHint="search" aria-label="Belege suchen" placeholder="Datei, Buchung oder Betrag …" value={query} onChange={(event) => { setQuery(event.target.value); setShown(STEP); }} />
            </label>
            <Select
              variant="toolbar"
              aria-label="Status"
              value={status}
              onChange={(value) => { setStatus(value); setShown(STEP); }}
              options={[{ value: "Alle" as const, label: "Jeder Status" }, ...RECEIPT_STATUSES.map((value) => ({ value, label: value }))]}
            />
            <Select
              variant="toolbar"
              aria-label="Zeitraum"
              value={period}
              onChange={(value) => { setPeriod(value); setShown(STEP); }}
              options={RECEIPT_PERIODS.map((value) => ({ value, label: value === "Alle" ? "Gesamter Zeitraum" : value }))}
            />
          </div>
          {!filtered.length ? (
            <Card><EmptyState icon={<Search />} title="Keine Belege gefunden" description="Ändere die Suche oder setze die Filter zurück." action={<Button onClick={resetFilters}>Filter zurücksetzen</Button>} /></Card>
          ) : months.map((month) => (
            <Section key={month.key} className="ledger-month" title={month.label} count={filtered.filter((item) => item.date.startsWith(month.key)).length}>
              <Card flush clip><List>{month.items.map(row)}</List></Card>
            </Section>
          ))}
          {filtered.length > shown ? (
            <div className="ledger-more">
              <Button onClick={() => setShown((value) => value + STEP)}>Weitere anzeigen</Button>
              <span>{shown} von {filtered.length}</span>
            </div>
          ) : null}
        </>
      )}

      {form ? (
        <ReceiptFormDialog
          editing={form.editing}
          onClose={() => setForm(null)}
          onSaved={(message) => { setForm(null); setNotice(message); reload(); }}
        />
      ) : null}

      {walking ? (
        <ReceiptWalkthrough
          mayUpload={mayUpload}
          onClose={(result) => {
            setWalking(false);
            if (result.uploaded) {
              setNotice(walkthroughSummary({ ...result, remaining: 0 }));
              reload();
            }
          }}
        />
      ) : null}

      {review.dialog}

      {archiveTarget ? (
        <Dialog label="Beleg archivieren" size="sm" onClose={() => { if (!archiving) setArchiveTarget(null); }}>
          <ModalHeader title="Beleg archivieren?" description="Die Datei bleibt für die Nachvollziehbarkeit erhalten und wird aus der aktiven Liste entfernt." closeDisabled={archiving} />
          <ModalBody className="ui-form">
            <Field label="Grund">
              <input className="ui-input" placeholder="Warum soll der Beleg archiviert werden?" value={archiveReason} onChange={(event) => setArchiveReason(event.target.value)} />
            </Field>
            {archiveError ? <Alert tone="danger">{archiveError}</Alert> : null}
          </ModalBody>
          <ModalFooter>
            <ModalCancel disabled={archiving} />
            <Button variant="danger" onClick={confirmArchive} disabled={archiving || !archiveReason.trim()} aria-busy={archiving}>
              {archiving ? "Wird archiviert …" : "Archivieren"}
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}
    </Page>
  );
}
