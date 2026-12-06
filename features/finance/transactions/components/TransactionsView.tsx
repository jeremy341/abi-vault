"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Filter, Plus, ReceiptText, Search, X } from "lucide-react";
import { useAccess } from "@/components/auth/AccessProvider";
import { BankInbox } from "@/components/accounts/BankInbox";
import { Alert, Button, ButtonLink, Card, DateMark, EmptyState, Field, List, Metric, Metrics, ModalBody, ModalCancel, ModalFooter, ModalHeader, Page, Row, Section, SkeletonRows, Status, Tabs } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import { archiveTransaction } from "@/features/finance/actions/corrections";
import { readBookingDraft } from "@/features/finance/manual/booking-draft";
import type { TransactionListItem } from "@/features/finance/actions/queries";
import { reviewedStatus, useReceiptReview } from "@/features/receipts/components/use-receipt-review";
import { normalizeSearchInput } from "@/features/search/results";
import { invalidateFinanceQuery } from "@/lib/finance/client-cache";
import { formatEuro } from "@/lib/ledger/format";
import { duplicateDraft, emptyDraft, monthSections, plainAmount, receiptMissingLabel, receiptReminderIsDue, requestedBookingType, searchedAmount, type BookingType, type MonthSection } from "../ledger";
import { setQueryParam } from "../query-params";
import { useTransactionFeed } from "../use-transaction-feed";
import { FilterDialog, NO_DETAIL_FILTERS, type DetailFilters } from "./FilterDialog";
import { isoToGerman, TransactionDetailDialog } from "./TransactionDetailDialog";
import { TransactionFormDialog, type FormTarget, type SaveNotice } from "./TransactionFormDialog";
import { TransactionMenu } from "./TransactionMenu";

type Direction = "Alle" | "Einnahmen" | "Ausgaben";

/** Where Beiträge and Erstattungen leave a booking proposal for this page. */
const BOOKING_DRAFT_KEY = "abi-vault:booking-draft";

const rowDate = (value: string) => new Date(value ? `${value.slice(0, 10)}T00:00:00` : Number.NaN);

function MonthSums({ section }: { section: MonthSection<TransactionListItem> }) {
  if (!section.complete) return null;
  return (
    <span className="ledger-sums">
      {section.incomeMinor > BigInt(0) ? <span data-tone="in"><span className="sr-only">Einnahmen </span>{formatEuro(section.incomeMinor, { sign: "always" })}</span> : null}
      {section.expenseMinor > BigInt(0) ? <span><span className="sr-only">Ausgaben </span>{formatEuro(-section.expenseMinor)}</span> : null}
    </span>
  );
}

export function TransactionsView({ bankEnabled }: { bankEnabled: boolean }) {
  const { can } = useAccess();
  const mayCreate = can("createTransactions");
  const mayUpload = can("uploadReceipts");
  const mayReview = can("reviewReceipts");
  const committee = can("viewOperationalTransactions");
  const { userId, orgId } = useAuth();
  const searchParams = useSearchParams();
  const filterRequest = searchParams.get("filter");
  const missingOnly = committee && (filterRequest === "receipt-missing" || filterRequest === "receipt-absent");
  const createRequest = searchParams.get("neu");
  const transactionRequest = searchParams.get("transaction");
  const searchRequest = normalizeSearchInput(searchParams.get("suche"));

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [literalQuery, setLiteralQuery] = useState("");
  const [direction, setDirection] = useState<Direction>("Alle");
  const [details, setDetails] = useState<DetailFilters>(NO_DETAIL_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [form, setForm] = useState<FormTarget | null>(null);
  const [detail, setDetail] = useState<TransactionListItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<TransactionListItem | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [archiveError, setArchiveError] = useState("");
  const [archiving, setArchiving] = useState(false);
  const [notice, setNotice] = useState<SaveNotice | null>(null);
  const [lastWallet, setLastWallet] = useState("");
  const saveKey = useRef<string | null>(null);
  const archiveKey = useRef("");

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!searchRequest) return;
    const timer = window.setTimeout(() => {
      setQuery(searchRequest);
      setSearch(searchRequest);
      setLiteralQuery(searchRequest);
      setDirection("Alle");
      setDetails(NO_DETAIL_FILTERS);
      setQueryParam("suche", null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [searchRequest]);

  const amount = search !== literalQuery && !details.min && !details.max ? searchedAmount(search) : null;
  const feed = useTransactionFeed({
    query: amount ? "" : search,
    category: details.category,
    direction,
    startDate: details.start || undefined,
    endDate: details.end || undefined,
    minAmount: amount ?? details.min,
    maxAmount: amount ?? details.max,
    receiptFilter: details.receipt,
    missingReceiptOnly: missingOnly,
    reviewFilter: details.review,
  }, { scope: `${orgId ?? "no-org"}:${userId ?? "anonymous"}`, revision });

  const { items, wallets, summary, loading } = feed;
  const defaultWallet = wallets.some((wallet) => wallet.id === lastWallet) ? lastWallet : wallets[0]?.id ?? "";
  const canOpenForm = wallets.length > 0;

  function reload() {
    invalidateFinanceQuery("transactions", "wallets", "dashboard-snapshot", "dashboard-overview-snapshot", "report-snapshot", "report-kpis", "receipts");
    setRevision((value) => value + 1);
  }

  function openCreate(type: BookingType = "Einnahme") {
    setNotice(null);
    setForm({ kind: "create", draft: emptyDraft(type, defaultWallet) });
  }

  /* `?neu=` links (quick actions) open the form once the registers are known. */
  useEffect(() => {
    if (createRequest === null) return;
    const type = requestedBookingType(createRequest);
    if (type && mayCreate && (loading || (feed.error && !defaultWallet))) return;
    const timer = window.setTimeout(() => {
      if (type && mayCreate) {
        if (defaultWallet) {
          /* Beiträge and Erstattungen hand over an amount and a generic title; the rest stays the committee's call. */
          let handover: ReturnType<typeof readBookingDraft> = null;
          try {
            handover = readBookingDraft(sessionStorage.getItem(BOOKING_DRAFT_KEY));
            sessionStorage.removeItem(BOOKING_DRAFT_KEY);
          } catch { /* Storage is optional; the form works without it. */ }
          setDetail(null);
          setNotice(null);
          setForm({ kind: "create", draft: { ...emptyDraft(handover?.type ?? type, defaultWallet), title: handover?.title ?? "", amount: handover?.amount ?? "" } });
        } else {
          setNotice({ tone: "warning", text: "Zum Buchen braucht es zuerst eine Kasse." });
        }
      }
      setQueryParam("neu", null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [createRequest, mayCreate, loading, feed.error, defaultWallet]);

  /* `?transaction=` links (other pages) open one booking. A booking beyond the loaded page is reported, not guessed. */
  useEffect(() => {
    if (!transactionRequest || loading || feed.error) return;
    const timer = window.setTimeout(() => {
      const match = items.find((item) => item.id === transactionRequest);
      if (match) setDetail(match);
      else setNotice({ tone: "warning", text: "Diese Buchung ist hier nicht zu sehen. Suche sie in der Liste." });
      setQueryParam("transaction", null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [transactionRequest, loading, feed.error, items]);

  function openDuplicate(booking: TransactionListItem) {
    const draft = duplicateDraft(booking, wallets);
    if (!draft) return;
    setDetail(null);
    setNotice(null);
    setForm({ kind: "create", draft, copiedFrom: booking.title, copiedFromId: booking.id });
  }

  function openEdit(booking: TransactionListItem) {
    setDetail(null);
    setNotice(null);
    setForm({
      kind: "edit",
      id: booking.id,
      draft: { type: booking.type === "income" ? "Einnahme" : "Ausgabe", title: booking.title, amount: plainAmount(booking.amountMinor), category: booking.category, walletId: booking.walletId ?? "", note: null },
    });
  }

  function openArchive(booking: TransactionListItem) {
    setDetail(null);
    setArchiveTarget(booking);
    setArchiveReason("");
    setArchiveError("");
    archiveKey.current = `archive-${booking.id}-${crypto.randomUUID()}`;
  }

  async function confirmArchive() {
    if (!archiveTarget || archiving || !archiveReason.trim()) return;
    setArchiving(true);
    setArchiveError("");
    try {
      const result = await archiveTransaction({ transactionId: archiveTarget.id, reason: archiveReason, idempotencyKey: archiveKey.current });
      if (!result.success) return setArchiveError(result.error.message);
      setNotice({ tone: "success", text: `„${archiveTarget.title}“ ist archiviert.` });
      setArchiveTarget(null);
      reload();
    } catch {
      setArchiveError("Das Archivieren wurde nicht bestätigt. Prüfe die Liste, bevor du es erneut versuchst.");
    } finally {
      setArchiving(false);
    }
  }

  const review = useReceiptReview({
    canReview: mayReview,
    onReviewed: (_, decision) => {
      setNotice({ tone: "success", text: `Der Beleg steht auf „${reviewedStatus(decision)}“.` });
      reload();
    },
  });

  function openReview(booking: TransactionListItem) {
    if (!booking.receiptId) return;
    setDetail(null);
    review.open({
      id: booking.receiptId,
      file: booking.receiptFile ?? "Beleg",
      type: booking.receiptType === "application/pdf" ? "PDF" : "Bild",
      transaction: booking.title,
      date: isoToGerman(booking.date),
      amount: Number(booking.amountMinor) / 100,
      status: booking.reviewStatus,
      needsOtherReviewer: Boolean(booking.needsOtherReviewer),
      createdByName: booking.createdByName,
      createdAt: booking.createdAt,
      uploadedByName: booking.uploadedByMe ? "Du" : undefined,
      reviewedByName: booking.reviewedByName,
      reviewedAt: booking.reviewedAt,
    });
  }

  function resetFilters() {
    setQuery("");
    setSearch("");
    setDirection("Alle");
    setDetails(NO_DETAIL_FILTERS);
    if (missingOnly) setQueryParam("filter", null);
  }

  const chips = [
    details.category !== "Alle" ? { label: details.category, clear: { category: "Alle" as const } } : null,
    details.start || details.end ? { label: `${details.start ? isoToGerman(details.start) : "Anfang"} bis ${details.end ? isoToGerman(details.end) : "heute"}`, clear: { start: "", end: "" } } : null,
    details.min || details.max ? { label: details.min && details.max ? `${details.min} bis ${details.max} €` : details.min ? `ab ${details.min} €` : `bis ${details.max} €`, clear: { min: "", max: "" } } : null,
    details.receipt !== "Alle" ? { label: `Beleg: ${details.receipt}`, clear: { receipt: "Alle" as const } } : null,
    details.review !== "Alle" ? { label: `Prüfstatus: ${details.review}`, clear: { review: "Alle" as const } } : null,
  ].filter((chip) => chip !== null);
  const filtered = Boolean(query.trim()) || direction !== "Alle" || missingOnly || chips.length > 0;
  const missingCount = summary?.missingReceiptCount ?? 0;
  const unavailable = feed.error && !summary;
  const total = (value: string | undefined) => (unavailable ? "–" : formatEuro(value ?? "0"));
  const sections = monthSections(items, feed.hasMore);

  return (
    <Page
      className="ledger-page"
      title="Buchungen"
      description={mayCreate ? "Alle Einnahmen und Ausgaben eurer Klasse. Tippe auf eine Buchung für Details, oder trage mit „Buchung erfassen“ eine neue ein." : "Alle Einnahmen und Ausgaben eurer Klasse. Tippe auf eine Buchung für Details."}
      aria-busy={loading || feed.refreshing}
      actions={mayCreate ? (
        <Button variant="primary" onClick={() => openCreate()} disabled={!canOpenForm}>
          <Plus aria-hidden="true" /> Buchung erfassen
        </Button>
      ) : undefined}
    >
      <LoadingStatus loading={loading} label="Buchungen werden geladen…" />
      {feed.refreshing ? <span className="sr-only" role="status">Buchungen werden aktualisiert…</span> : null}
      {feed.error ? <Alert tone="danger" action={<Button size="sm" onClick={feed.retry}>Erneut laden</Button>}>Die Buchungen konnten nicht geladen werden.</Alert> : null}
      {notice ? <Alert tone={notice.tone} action={<Button variant="ghost" size="sm" iconOnly aria-label="Meldung schließen" onClick={() => setNotice(null)}><X aria-hidden="true" /></Button>}>{notice.text}</Alert> : null}

      {!loading && !feed.error && !wallets.length ? (
        <Card>
          <EmptyState
            icon={<ReceiptText />}
            title="Noch keine Kasse"
            description={can("manageWallets") ? "Lege zuerst eine Kasse an, um Einnahmen und Ausgaben zu buchen." : "Bitte den Finanzausschuss, zuerst eine Kasse anzulegen."}
            action={can("manageWallets") ? <ButtonLink variant="primary" href="/dashboard/funds?neu=1&from=booking">Erste Kasse anlegen</ButtonLink> : undefined}
          />
        </Card>
      ) : null}

      <Metrics className="ledger-totals" aria-label="Summen aller Buchungen">
        <Metric label="Einnahmen" value={<LoadingText loading={loading}>{total(summary?.incomeMinor)}</LoadingText>} />
        <Metric label="Ausgaben" value={<LoadingText loading={loading}>{total(summary?.expenseMinor)}</LoadingText>} />
        <Metric label="Saldo" value={<LoadingText loading={loading}>{total(summary?.netMinor)}</LoadingText>} />
      </Metrics>

      {bankEnabled && can("manageWallets") ? (
        <BankInbox
          bookings={items.map((item) => ({ id: item.id, title: item.title, amountMinor: Number(item.amountMinor), date: item.date, fromBank: Boolean(item.fromBank) }))}
          onBooked={reload}
        />
      ) : null}

      <div className="ledger-filters">
        <div className="ledger-toolbar" data-missing={committee && (missingCount > 0 || missingOnly) ? true : undefined}>
          <label className="ui-input-wrap ledger-search">
            <Search aria-hidden="true" />
            <input className="ui-input" type="search" enterKeyHint="search" aria-label="Buchungen durchsuchen" placeholder="Suchen …" value={query} onChange={(event) => { setLiteralQuery(""); setQuery(event.target.value); }} />
          </label>
          <div className="ledger-type">
            <Tabs label="Typ" value={direction} onChange={setDirection} items={(["Alle", "Einnahmen", "Ausgaben"] as const).map((value) => ({ value, label: value }))} />
          </div>
          {committee && (missingCount > 0 || missingOnly) ? (
            <Button className="ledger-missing" aria-pressed={missingOnly} onClick={() => setQueryParam("filter", missingOnly ? null : "receipt-missing")}>
              Beleg fehlt <span className="ledger-count">{missingCount}</span>
            </Button>
          ) : null}
          <Button className="ledger-filter" aria-label={chips.length ? `Filter, ${chips.length} aktiv` : "Filter"} onClick={() => setFilterOpen(true)}>
            <Filter aria-hidden="true" /> <span className="ledger-filter-word">Filter</span>{chips.length ? <span className="ledger-count">{chips.length}</span> : null}
          </Button>
        </div>
        {filtered ? (
          <div className="ledger-result">
            <span role="status">{feed.refreshing || loading ? "Wird gesucht …" : `${feed.totalCount} Treffer`}</span>
            {chips.length ? (
              <span className="ui-chips">
                {chips.map((chip) => (
                  <button key={chip.label} type="button" aria-label={`Filter entfernen: ${chip.label}`} onClick={() => setDetails((current) => ({ ...current, ...chip.clear }))}>
                    {chip.label} <X aria-hidden="true" />
                  </button>
                ))}
              </span>
            ) : null}
            <span className="ledger-result-end">
              {missingOnly && mayUpload ? <ButtonLink href="/dashboard/receipts?ansicht=fehlt" variant="ghost" size="sm">Belege nachreichen</ButtonLink> : null}
              <Button variant="ghost" size="sm" onClick={resetFilters}>Zurücksetzen</Button>
            </span>
          </div>
        ) : null}
      </div>

      {loading ? (
        <Card flush><SkeletonRows rows={6} label="Buchungen werden geladen…" /></Card>
      ) : unavailable ? null : !items.length ? (
        <Card>
          {summary && summary.transactionCount > 0 ? (
            <EmptyState icon={<Search />} title="Keine Buchungen gefunden" description="Ändere die Suche oder setze die Filter zurück." action={<Button onClick={resetFilters}>Filter zurücksetzen</Button>} />
          ) : (
            <EmptyState icon={<ReceiptText />} title="Noch keine Buchungen" description="Die erste Einnahme oder Ausgabe erscheint hier." action={mayCreate ? <Button variant="primary" onClick={() => openCreate()} disabled={!canOpenForm}>Buchung erfassen</Button> : undefined} />
          )}
        </Card>
      ) : (
        sections.map((section) => (
          <Section key={section.key} className="ledger-month" title={section.label} count={section.complete ? section.items.length : undefined} actions={<MonthSums section={section} />}>
            <Card flush clip>
              <List>
                {section.items.map((booking) => {
                  const missing = receiptMissingLabel(booking);
                  return (
                    <Row
                      key={booking.id}
                      className="ui-row-detail"
                      onClick={() => setDetail(booking)}
                      leading={<DateMark date={rowDate(booking.date)} />}
                      title={booking.title}
                      subtitle={<>{booking.category} · {booking.account}{booking.createdByName ? <span className="ui-wide-only"> · {booking.createdByName}</span> : null}</>}
                      trailing={
                        <>
                          <span className="ui-amount" data-tone={booking.type !== "expense" ? "in" : undefined}>{formatEuro(booking.amountMinor, { sign: "always" })}</span>
                          {missing || booking.receiptFile ? (
                            <span className="finance-transaction-statuses">
                              {missing ? <Status tone={receiptReminderIsDue(booking) ? "danger" : "warning"}>{missing}</Status> : null}
                              {!booking.receiptFile ? null : booking.reviewStatus === "Geprüft"
                                ? <span className="ui-label-muted">Geprüft</span>
                                : <Status tone={booking.reviewStatus === "Ungültig" ? "danger" : "warning"}>{booking.reviewStatus}</Status>}
                            </span>
                          ) : null}
                        </>
                      }
                      actions={
                        <TransactionMenu
                          label={booking.title}
                          receiptLabel={booking.reviewStatus === "Zu prüfen" && mayReview ? "Beleg prüfen" : "Beleg ansehen"}
                          onReceipt={booking.receiptId ? () => openReview(booking) : undefined}
                          onAttach={!booking.receiptId && booking.canAttach && mayUpload ? () => setDetail(booking) : undefined}
                          onDuplicate={mayCreate && booking.type !== "transfer" && canOpenForm ? () => openDuplicate(booking) : undefined}
                          onEdit={booking.canEdit ? () => openEdit(booking) : undefined}
                          onArchive={booking.canDelete ? () => openArchive(booking) : undefined}
                        />
                      }
                    />
                  );
                })}
              </List>
            </Card>
          </Section>
        ))
      )}

      {feed.hasMore ? (
        <div className="ledger-more">
          <Button onClick={feed.loadMore} disabled={feed.loadingMore || feed.error} aria-busy={feed.loadingMore}>{feed.loadingMore ? "Wird geladen …" : "Weitere laden"}</Button>
          <span>{items.length} von {feed.totalCount}</span>
        </div>
      ) : null}

      {filterOpen ? <FilterDialog value={details} receipts={committee} onClose={() => setFilterOpen(false)} onApply={(next) => { setDetails(next); setFilterOpen(false); }} /> : null}

      {form ? (
        <TransactionFormDialog
          target={form}
          wallets={wallets}
          mayAttach={mayUpload}
          keyRef={saveKey}
          onClose={() => setForm(null)}
          onSaved={(saved) => {
            if (saved.walletId) setLastWallet(saved.walletId);
            setForm(null);
            setNotice(saved);
            reload();
          }}
        />
      ) : null}

      {detail ? (
        <TransactionDetailDialog
          booking={detail}
          mayAttach={mayUpload}
          onClose={() => setDetail(null)}
          onAttached={() => { setDetail(null); setNotice({ tone: "success", text: "Der Beleg ist gespeichert und wartet auf die Prüfung." }); reload(); }}
          onReceipt={detail.receiptId ? () => openReview(detail) : undefined}
          onDuplicate={mayCreate && detail.type !== "transfer" && canOpenForm ? () => openDuplicate(detail) : undefined}
          onEdit={detail.canEdit ? () => openEdit(detail) : undefined}
          onArchive={detail.canDelete ? () => openArchive(detail) : undefined}
        />
      ) : null}

      {review.dialog}

      {archiveTarget ? (
        <Dialog label="Buchung archivieren" size="sm" onClose={() => { if (!archiving) setArchiveTarget(null); }}>
          <ModalHeader title="Buchung archivieren?" description="Die Buchung zählt dann nicht mehr in den Summen. Sie bleibt im Änderungsverlauf sichtbar." closeDisabled={archiving} />
          <ModalBody className="ui-form">
            <Field label="Grund">
              <textarea className="ui-input" rows={3} placeholder="Warum soll die Buchung archiviert werden?" value={archiveReason} onChange={(event) => setArchiveReason(event.target.value)} />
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
