"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { ArrowDownLeft, ArrowUpRight, Filter, Plus, ReceiptText, Search } from "lucide-react";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Facts,
  Field,
  List,
  Metric,
  Metrics,
  ModalBody,
  ModalCancel,
  ModalFooter,
  ModalHeader,
  Page,
  Row,
  Section,
  SkeletonRows,
  Status,
  Tabs,
  Tile,
  type Tone,
} from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { Pagination } from "@/components/ui/pagination";
import { LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import { getDashboardSnapshot } from "@/features/finance/actions/queries";
import { createManualTransactionFromUi } from "@/features/finance/actions/manual-ui";
import { archiveTransaction as archiveTransactionAction, correctTransactionFromUi } from "@/features/finance/actions/corrections";
import { cachedFinanceQuery, getFinanceCacheState, invalidateFinanceQuery, subscribeFinanceQuery } from "@/lib/finance/client-cache";
import { RowActionMenu } from "@/components/ui/row-actions";
import { createReceiptDownloadUrl, reviewReceipt } from "@/features/receipts/actions/receipts";
import { ReceiptReviewDialog, type ReceiptReviewDecision, type ReceiptReviewDialogReceipt } from "@/components/receipts/ReceiptReviewDialog";
import { formatEuro } from "@/lib/ledger/format";
import { groupByDay } from "@/lib/ledger/group";

const PAGE_SIZE = 25;
const CATEGORIES = ["Material", "Sonstiges", "Veranstaltung"] as const;

type Category = "Material" | "Sonstiges" | "Veranstaltung";
type ReceiptFilter = "Alle" | "Vorhanden" | "Fehlt";
type ReviewFilter = "Alle" | "Geprüft" | "Zu prüfen" | "Ungültig";
type AccountFilter = string;
type Transaction = {
  id: number | string;
  title: string;
  category: Category;
  date: string;
  amount: number;
  receipt?: string;
  receiptId: string | null;
  receiptType: string | null;
  reviewStatus: string;
  createdByName: string | null;
  createdAt: string;
  account: AccountFilter;
  walletId: string | null;
  type: "income" | "expense" | "transfer";
  createdBy: string | null;
  canEdit: boolean;
  canDelete: boolean;
};

type ServerTransaction = {
  id: string;
  title: string;
  category: string;
  date: string;
  amountMinor: string;
  type: "income" | "expense" | "transfer";
  receipt: boolean;
  receiptFile: string | null;
  receiptId: string | null;
  receiptType: string | null;
  reviewStatus: string;
  createdByName: string | null;
  createdAt: string;
  account: string;
  walletId: string | null;
  createdBy: string | null;
  canEdit: boolean;
  canDelete: boolean;
};

function mapTransaction(item: ServerTransaction): Transaction {
  return {
    id: item.id,
    title: item.title,
    category: item.category as Category,
    date: item.date ? displayDate(fromIso(item.date)) : displayDate(new Date()),
    amount: Number(item.amountMinor) / 100,
    receipt: item.receiptFile ?? (item.receipt ? "receipt" : undefined),
    receiptId: item.receiptId,
    receiptType: item.receiptType,
    reviewStatus: item.reviewStatus as Transaction["reviewStatus"],
    createdByName: item.createdByName,
    createdAt: item.createdAt,
    account: item.account,
    walletId: item.walletId,
    type: item.type,
    createdBy: item.createdBy,
    canEdit: item.canEdit,
    canDelete: item.canDelete,
  };
}


const parseDate = (value: string) => {
  const [day, month, year] = value.split(".").map(Number);
  return new Date(year, month - 1, day);
};
const fromIso = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};
const displayDate = (date: Date) =>
  `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
const toCents = (amount: number) => Math.round(amount * 100);
const euro = (amount: number) => formatEuro(toCents(amount));
const signedEuro = (amount: number) => formatEuro(toCents(amount), { sign: "always" });
const reviewTone = (status: string): Tone => (status === "Geprüft" ? "success" : status === "Ungültig" ? "danger" : "warning");

type TrendDirection = "positive" | "negative" | "neutral";
type Trend = { label: string; direction: TrendDirection };

function trendFor(current: number, previous: number, increaseIsPositive = true): Trend {
  if (current === 0 && previous === 0) return { label: "—", direction: "neutral" };
  if (previous === 0) return { label: "Neu", direction: current > 0 === increaseIsPositive ? "positive" : "negative" };

  const change = ((current - previous) / Math.abs(previous)) * 100;
  const direction = change === 0
    ? "neutral"
    : change > 0 === increaseIsPositive
      ? "positive"
      : "negative";
  return {
    label: `${change >= 0 ? "+" : "−"}${Math.abs(change).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %`,
    direction,
  };
}

function calculateTrends(items: Transaction[]): { income: Trend; expense: Trend; net: Trend } {
  if (!items.length) {
    const empty = trendFor(0, 0);
    return { income: empty, expense: empty, net: empty };
  }

  const latest = items.reduce((latestDate, item) => {
    const date = parseDate(item.date);
    return date > latestDate ? date : latestDate;
  }, parseDate(items[0].date));
  const currentMonth = latest.getMonth();
  const currentYear = latest.getFullYear();
  const previousMonth = currentMonth === 0 ? 11 : currentMonth - 1;
  const previousYear = currentMonth === 0 ? currentYear - 1 : currentYear;
  const inPeriod = (item: Transaction, month: number, year: number) => {
    const date = parseDate(item.date);
    return date.getMonth() === month && date.getFullYear() === year;
  };
  const totalsFor = (month: number, year: number) => {
    const periodItems = items.filter((item) => inPeriod(item, month, year));
    const income = periodItems.filter((item) => item.amount >= 0).reduce((sum, item) => sum + item.amount, 0);
    const expense = periodItems.filter((item) => item.amount < 0).reduce((sum, item) => sum + Math.abs(item.amount), 0);
    return { income, expense, net: income - expense };
  };
  const current = totalsFor(currentMonth, currentYear);
  const previous = totalsFor(previousMonth, previousYear);
  return {
    income: trendFor(current.income, previous.income),
    expense: trendFor(current.expense, previous.expense, false),
    net: trendFor(current.net, previous.net),
  };
}

export default function TransactionsPage() {
  const { userId, orgId } = useAuth();
  const cacheScope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  type DashboardResult = Awaited<ReturnType<typeof getDashboardSnapshot>>;
  const initialSnapshot = getFinanceCacheState<DashboardResult>("dashboard-snapshot", cacheScope);
  const [items, setItems] = useState<Transaction[]>(() => initialSnapshot.data?.ok ? initialSnapshot.data.transactions.map(mapTransaction) : []);
  const [cashRegisters, setCashRegisters] = useState<Array<{ id: string; name: string }>>(() => initialSnapshot.data?.ok ? initialSnapshot.data.wallets.map((item) => ({ id: item.id, name: item.name })) : []);
  const [selectedCashRegisterId, setSelectedCashRegisterId] = useState(() => initialSnapshot.data?.ok ? initialSnapshot.data.wallets[0]?.id ?? "" : "");
  const [transactionsLoading, setTransactionsLoading] = useState(!initialSnapshot.data?.ok);
  const [walletLoading, setWalletLoading] = useState(!initialSnapshot.data?.ok);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(Boolean(initialSnapshot.data?.ok && !initialSnapshot.fresh));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const idempotencyKey = useRef<string | null>(null);
  const archiveIdempotencyKey = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    const applyResult = (result: DashboardResult) => {
      if (!active) return;
      if (!result.ok) {
        setLoadError("Die Transaktionen konnten nicht geladen werden.");
        return;
      }
      setItems(result.transactions.map(mapTransaction));
      const nextWallets = result.wallets.map((item) => ({ id: item.id, name: item.name }));
      setCashRegisters(nextWallets);
      setSelectedCashRegisterId((current: string) => current || nextWallets[0]?.id || "");
      setLoadError("");
      setTransactionsLoading(false);
      setWalletLoading(false);
    };
    const unsubscribe = subscribeFinanceQuery("dashboard-snapshot", (value) => applyResult(value as DashboardResult), cacheScope);
    cachedFinanceQuery("dashboard-snapshot", getDashboardSnapshot, { scope: cacheScope })
      .then(applyResult)
      .catch(() => {
        if (active) setLoadError("Die Transaktionen konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) { setTransactionsLoading(false); setWalletLoading(false); setRefreshing(false); }
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [cacheScope]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"Alle" | Category>("Alle");
  const [type, setType] = useState<"Alle" | "Einnahmen" | "Ausgaben">("Alle");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [draftStart, setDraftStart] = useState("");
  const [draftEnd, setDraftEnd] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [receiptFilter, setReceiptFilter] = useState<ReceiptFilter>("Alle");
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("Alle");
  const [draftMinAmount, setDraftMinAmount] = useState("");
  const [draftMaxAmount, setDraftMaxAmount] = useState("");
  const [draftReceiptFilter, setDraftReceiptFilter] =
    useState<ReceiptFilter>("Alle");
  const [draftReviewFilter, setDraftReviewFilter] =
    useState<ReviewFilter>("Alle");
  const [filterOpen, setFilterOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Transaction | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [page, setPage] = useState(1);
  const [newTitle, setNewTitle] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newCategory, setNewCategory] = useState<Category>("Sonstiges");
  const [newType, setNewType] = useState<"Einnahme" | "Ausgabe">("Einnahme");
  const [correctionReason, setCorrectionReason] = useState("");
  const [receiptReviewTarget, setReceiptReviewTarget] = useState<{ id: string; receipt: ReceiptReviewDialogReceipt } | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [receiptPreviewLoading, setReceiptPreviewLoading] = useState(false);
  const [receiptPreviewError, setReceiptPreviewError] = useState("");
  const [receiptReviewError, setReceiptReviewError] = useState("");

  const results = useMemo(
    () =>
      items
        .filter((item) => {
          const search = query.trim().toLowerCase();
          const date = parseDate(item.date);
          return (
            (!search ||
              `${item.title} ${item.category} ${item.date}`
                .toLowerCase()
                .includes(search)) &&
            (category === "Alle" || item.category === category) &&
            (type === "Alle" ||
              (type === "Einnahmen" ? item.amount >= 0 : item.amount < 0)) &&
            (!start || date >= fromIso(start)) &&
            (!end || date <= fromIso(end)) &&
            (!minAmount ||
              Math.abs(item.amount) >= Number(minAmount.replace(",", "."))) &&
            (!maxAmount ||
              Math.abs(item.amount) <= Number(maxAmount.replace(",", "."))) &&
            (receiptFilter === "Alle" ||
              (receiptFilter === "Vorhanden"
                ? Boolean(item.receipt)
                : !item.receipt)) &&
            (reviewFilter === "Alle" || item.reviewStatus === reviewFilter)
          );
        })
        .sort(
          (a, b) => parseDate(b.date).getTime() - parseDate(a.date).getTime(),
        ),
    [
      category,
      end,
      items,
      maxAmount,
      minAmount,
      query,
      receiptFilter,
      reviewFilter,
      start,
      type,
    ],
  );

  const pages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = results.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const rangeStart = results.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, results.length);
  const totalIncome = items
    .filter((item) => item.amount >= 0)
    .reduce((sum, item) => sum + item.amount, 0);
  const totalExpense = items
    .filter((item) => item.amount < 0)
    .reduce((sum, item) => sum + Math.abs(item.amount), 0);
  const netBalance = totalIncome - totalExpense;
  const trends = useMemo(() => calculateTrends(items), [items]);
  const activeFilterCount = [
    query.trim() ? 1 : 0,
    category !== "Alle" ? 1 : 0,
    type !== "Alle" ? 1 : 0,
    start || end ? 1 : 0,
    minAmount || maxAmount ? 1 : 0,
    receiptFilter !== "Alle" ? 1 : 0,
    reviewFilter !== "Alle" ? 1 : 0,
  ].reduce((sum, value) => sum + value, 0);
  const dialogFilterCount = [start || end, minAmount || maxAmount, receiptFilter !== "Alle", reviewFilter !== "Alle"].filter(Boolean).length;

  function resetFilters() {
    setQuery("");
    setCategory("Alle");
    setType("Alle");
    setStart("");
    setEnd("");
    setDraftStart("");
    setDraftEnd("");
    setMinAmount("");
    setMaxAmount("");
    setReceiptFilter("Alle");
    setReviewFilter("Alle");
    setDraftMinAmount("");
    setDraftMaxAmount("");
    setDraftReceiptFilter("Alle");
    setDraftReviewFilter("Alle");
    setPage(1);
  }
  function openFilters() {
    setDraftStart(start);
    setDraftEnd(end);
    setDraftMinAmount(minAmount);
    setDraftMaxAmount(maxAmount);
    setDraftReceiptFilter(receiptFilter);
    setDraftReviewFilter(reviewFilter);
    setFilterOpen(true);
  }
  function applyFilters() {
    setStart(draftStart);
    setEnd(draftEnd);
    setMinAmount(draftMinAmount);
    setMaxAmount(draftMaxAmount);
    setReceiptFilter(draftReceiptFilter);
    setReviewFilter(draftReviewFilter);
    setPage(1);
    setFilterOpen(false);
  }

  const loading = transactionsLoading || walletLoading;

  async function addTransaction() {
    if (saving) return;
    const amount = Number(newAmount.replace(",", "."));
    if (!newTitle.trim() || !Number.isFinite(amount) || (!editing && !selectedCashRegisterId) || (editing && !correctionReason.trim())) {
      setFormError(editing ? "Bitte Bezeichnung, Betrag und Korrekturgrund ausfüllen." : "Bitte Kasse, Bezeichnung und Betrag vollständig ausfüllen.");
      return;
    }
    setSaving(true);
    setFormError("");
    idempotencyKey.current ??= `ui-${crypto.randomUUID()}`;
    try {
      if (editing) {
        const corrected = await correctTransactionFromUi({
          transactionId: editing.id.toString(),
          title: newTitle.trim(),
          amount: newAmount,
          direction: newType === "Einnahme" ? "income" : "expense",
          categoryName: newType === "Einnahme" ? "Verkäufe" : newCategory,
          reason: correctionReason,
          idempotencyKey: idempotencyKey.current,
        });
        if (!corrected.success) {
          setFormError(corrected.error.message);
          return;
        }
        setItems((current) => current.map((item) => item.id === editing.id ? {
          ...item,
          id: corrected.data.id,
          title: newTitle.trim(),
          amount: newType === "Ausgabe" ? -Math.abs(amount) : Math.abs(amount),
          type: newType === "Einnahme" ? "income" : "expense",
          category: newCategory,
          canEdit: true,
        } : item));
        setAddOpen(false);
        setEditing(null);
        setCorrectionReason("");
        invalidateFinanceQuery("transactions", "wallets", "dashboard-snapshot", "report-snapshot", "report-kpis");
        idempotencyKey.current = null;
        return;
      }
      const persisted = await createManualTransactionFromUi({
        title: newTitle.trim(),
        amount: newAmount,
        direction: newType === "Einnahme" ? "income" : "expense",
        categoryName: newType === "Einnahme" ? "Verkäufe" : newCategory,
        walletId: selectedCashRegisterId,
        idempotencyKey: idempotencyKey.current,
      });
      if (!persisted.ok) {
        setFormError("Die Transaktion konnte nicht gespeichert werden.");
        return;
      }
      const selectedCashRegister = cashRegisters.find((item) => item.id === selectedCashRegisterId);
    setItems((current) => [
      {
        id: persisted.id,
        title: newTitle.trim(),
        category: newCategory,
        date: displayDate(new Date()),
        amount: newType === "Ausgabe" ? -Math.abs(amount) : Math.abs(amount),
        reviewStatus: "Zu prüfen",
        receiptId: null,
        receiptType: null,
        createdByName: null,
        createdAt: new Date().toISOString(),
        account: selectedCashRegister?.name ?? "Nicht zugeordnet",
        walletId: selectedCashRegisterId,
        type: newType === "Einnahme" ? "income" : "expense",
        createdBy: null,
        canEdit: true,
        canDelete: false,
      },
      ...current,
    ]);
    setNewTitle("");
    setNewAmount("");
    setAddOpen(false);
    setPage(1);
      invalidateFinanceQuery("transactions", "wallets", "dashboard-snapshot", "report-snapshot", "report-kpis");
      idempotencyKey.current = null;
    } finally {
      setSaving(false);
    }
  }

  function openEdit(transaction: Transaction) {
    setSelected(null);
    setEditing(transaction);
    setNewTitle(transaction.title);
    setNewAmount(Math.abs(transaction.amount).toFixed(2).replace(".", ","));
    setNewType(transaction.type === "income" ? "Einnahme" : "Ausgabe");
    setNewCategory(transaction.category);
    setCorrectionReason("");
    setFormError("");
    setAddOpen(true);
  }

  function closeTransactionModal() {
    if (saving) return;
    setAddOpen(false);
    setEditing(null);
    setCorrectionReason("");
    setFormError("");
  }

  function openArchive(transaction: Transaction) {
    setSelected(null);
    setArchiveTarget(transaction);
    setArchiveReason("");
    setActionError("");
    archiveIdempotencyKey.current = `archive-${transaction.id}-${crypto.randomUUID()}`;
  }

  async function openReceiptReview(transaction: Transaction) {
    if (!transaction.receiptId) return;
    setReceiptReviewTarget({
      id: transaction.receiptId,
        receipt: {
        file: transaction.receipt ?? "Beleg",
        type: transaction.receiptType === "application/pdf" ? "PDF" : "Bild",
        transaction: transaction.title,
        date: transaction.date,
        amount: transaction.amount,
          status: transaction.reviewStatus,
          createdByName: transaction.createdByName,
          createdAt: transaction.createdAt,
      },
    });
    setReceiptPreviewUrl(null);
    setReceiptPreviewError("");
    setReceiptReviewError("");
    setReceiptPreviewLoading(true);
    const result = await createReceiptDownloadUrl(transaction.receiptId);
    if (result.success) setReceiptPreviewUrl(result.data.url);
    else setReceiptPreviewError(result.error.message);
    setReceiptPreviewLoading(false);
  }

  async function decideReceiptReview(decision: ReceiptReviewDecision) {
    if (!receiptReviewTarget || saving) return;
    setSaving(true);
    setReceiptReviewError("");
    try {
      const result = await reviewReceipt({ receiptId: receiptReviewTarget.id, status: decision });
      if (!result.success) {
        setReceiptReviewError(result.error.message);
        return;
      }
      const nextStatus = decision === "approved" ? "Geprüft" : decision === "rejected" ? "Ungültig" : "Zu prüfen";
      setItems((current) => current.map((item) => item.receiptId === receiptReviewTarget.id ? { ...item, reviewStatus: nextStatus } : item));
      setReceiptReviewTarget(null);
      invalidateFinanceQuery("transactions", "receipts", "dashboard-snapshot", "report-snapshot", "report-kpis");
    } finally {
      setSaving(false);
    }
  }

  async function confirmArchiveTransaction() {
    if (!archiveTarget || saving || !archiveReason.trim()) return;
    setSaving(true);
    setActionError("");
    try {
      const result = await archiveTransactionAction({
        transactionId: archiveTarget.id.toString(),
        reason: archiveReason,
        idempotencyKey: archiveIdempotencyKey.current ?? `archive-${archiveTarget.id}`,
      });
      if (!result.success) {
        setActionError(result.error.message);
        return;
      }
      setItems((current) => current.filter((item) => item.id !== archiveTarget.id));
      setArchiveTarget(null);
      setArchiveReason("");
      archiveIdempotencyKey.current = null;
      invalidateFinanceQuery("transactions", "wallets", "dashboard-snapshot", "report-snapshot", "report-kpis");
    } finally {
      setSaving(false);
    }
  }

  const dayGroups = groupByDay(visible, (item) => parseDate(item.date));
  const canCreate = !loading && Boolean(selectedCashRegisterId) && !loadError;
  const openCreate = () => { setEditing(null); setFormError(""); setNewTitle(""); setNewAmount(""); setAddOpen(true); };
  const unavailable = Boolean(loadError) && !items.length;
  const total = (value: number) => (unavailable ? "–" : euro(value));
  const trendDetail = (trend: Trend) => (trend.label === "—" ? undefined : `${trend.label} zum Vormonat`);

  return (
    <Page
      title="Transaktionen"
      eyebrow="Abi 2026"
      aria-busy={loading}
      actions={
        <Button variant="primary" onClick={openCreate} disabled={!canCreate}>
          <Plus aria-hidden="true" /> Transaktion erfassen
        </Button>
      }
    >
      <LoadingStatus loading={loading} label="Transaktionen werden geladen…" />
      {refreshing && !loading ? <span className="sr-only" role="status">Transaktionen werden aktualisiert…</span> : null}
      {loadError ? <Alert tone="danger">{loadError}</Alert> : null}

      <Metrics aria-label="Summen aller Buchungen">
        <Metric label="Einnahmen" value={<LoadingText loading={loading}>{total(totalIncome)}</LoadingText>} detail={trendDetail(trends.income)} />
        <Metric label="Ausgaben" value={<LoadingText loading={loading}>{total(totalExpense)}</LoadingText>} detail={trendDetail(trends.expense)} />
        <Metric label="Saldo" value={<LoadingText loading={loading}>{total(netBalance)}</LoadingText>} detail={trendDetail(trends.net)} />
      </Metrics>

      <div className="ui-toolbar">
        <label className="ui-input-wrap">
          <Search aria-hidden="true" />
          <input
            className="ui-input"
            type="search"
            aria-label="Transaktionen durchsuchen"
            placeholder="Transaktionen durchsuchen …"
            value={query}
            disabled={loading}
            onChange={(event) => { setQuery(event.target.value); setPage(1); }}
          />
        </label>
        <Tabs
          label="Typ"
          value={type}
          onChange={(value) => { setType(value); setPage(1); }}
          items={[
            { value: "Alle", label: "Alle" },
            { value: "Einnahmen", label: "Einnahmen" },
            { value: "Ausgaben", label: "Ausgaben" },
          ]}
        />
        <select
          className="ui-input"
          aria-label="Kategorie"
          value={category}
          onChange={(event) => { setCategory(event.target.value as typeof category); setPage(1); }}
        >
          <option value="Alle">Alle Kategorien</option>
          {CATEGORIES.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <Button onClick={openFilters}>
          <Filter aria-hidden="true" /> Filter{dialogFilterCount ? ` · ${dialogFilterCount}` : ""}
        </Button>
        {activeFilterCount ? <Button variant="ghost" onClick={resetFilters}>Zurücksetzen</Button> : null}
      </div>

      {loading && !items.length ? (
        <Card flush><SkeletonRows rows={6} label="Transaktionen werden geladen…" /></Card>
      ) : unavailable ? null : !visible.length ? (
        <Card>
          {items.length ? (
            <EmptyState
              icon={<Search />}
              title="Keine Transaktionen gefunden"
              description="Ändere die Suche oder setze die Filter zurück."
              action={<Button onClick={resetFilters}>Filter zurücksetzen</Button>}
            />
          ) : (
            <EmptyState
              icon={<ReceiptText />}
              title="Noch keine Transaktionen"
              description="Die erste Einnahme oder Ausgabe erscheint hier."
              action={<Button variant="primary" onClick={openCreate} disabled={!canCreate}>Transaktion erfassen</Button>}
            />
          )}
        </Card>
      ) : (
        dayGroups.map((group) => (
          <Section key={group.key} title={group.label}>
            <Card flush clip>
              <List>
                {group.items.map((transaction) => (
                  <Row
                    key={transaction.id}
                    onClick={() => setSelected(transaction)}
                    leading={<Tile>{transaction.amount >= 0 ? <ArrowDownLeft /> : <ArrowUpRight />}</Tile>}
                    title={transaction.title}
                    subtitle={[transaction.category, transaction.account, transaction.createdByName].filter(Boolean).join(" · ")}
                    trailing={
                      <>
                        <span className="ui-amount" data-tone={transaction.amount >= 0 ? "in" : undefined}>{signedEuro(transaction.amount)}</span>
                        {transaction.receipt
                          ? <Status tone={reviewTone(transaction.reviewStatus)}>{transaction.reviewStatus}</Status>
                          : <Status>Ohne Beleg</Status>}
                      </>
                    }
                    actions={
                      <RowActionMenu
                        label={transaction.title}
                        canEdit={transaction.canEdit}
                        canDelete={transaction.canDelete}
                        onEdit={() => openEdit(transaction)}
                        onDelete={() => openArchive(transaction)}
                        onReceipt={transaction.receiptId ? () => { void openReceiptReview(transaction); } : undefined}
                        receiptLabel={transaction.receiptId ? transaction.reviewStatus === "Zu prüfen" ? "Beleg prüfen" : "Beleg ansehen" : undefined}
                      />
                    }
                  />
                ))}
              </List>
            </Card>
          </Section>
        ))
      )}

      {results.length > PAGE_SIZE ? (
        <div className="ui-pager">
          <span>{rangeStart}–{rangeEnd} von {results.length}</span>
          <Pagination page={currentPage} pageCount={pages} onPageChange={(next) => { setPage(next); window.scrollTo({ top: 0 }); }} />
        </div>
      ) : null}

      {filterOpen ? (
        <Dialog label="Transaktionen filtern" onClose={() => setFilterOpen(false)}>
          <ModalHeader title="Filter" closeLabel="Filter schließen" />
          <ModalBody className="ui-form">
            <div className="ui-field-grid">
              <Field label="Von">
                <input className="ui-input" type="date" value={draftStart} onChange={(event) => setDraftStart(event.target.value)} />
              </Field>
              <Field label="Bis">
                <input className="ui-input" type="date" min={draftStart} value={draftEnd} onChange={(event) => setDraftEnd(event.target.value)} />
              </Field>
              <Field label="Betrag ab">
                <input className="ui-input" inputMode="decimal" placeholder="0,00" value={draftMinAmount} onChange={(event) => setDraftMinAmount(event.target.value)} />
              </Field>
              <Field label="Betrag bis">
                <input className="ui-input" inputMode="decimal" placeholder="1000,00" value={draftMaxAmount} onChange={(event) => setDraftMaxAmount(event.target.value)} />
              </Field>
            </div>
            <div className="ui-field">
              <span className="ui-label">Beleg</span>
              <Tabs label="Beleg" value={draftReceiptFilter} onChange={setDraftReceiptFilter} items={(["Alle", "Vorhanden", "Fehlt"] as const).map((value) => ({ value, label: value }))} />
            </div>
            <div className="ui-field">
              <span className="ui-label">Prüfstatus</span>
              <Tabs label="Prüfstatus" value={draftReviewFilter} onChange={setDraftReviewFilter} items={(["Alle", "Geprüft", "Zu prüfen", "Ungültig"] as const).map((value) => ({ value, label: value }))} />
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" data-push="start" onClick={() => { resetFilters(); setFilterOpen(false); }}>Zurücksetzen</Button>
            <ModalCancel />
            <Button variant="primary" onClick={applyFilters}>Filter anwenden</Button>
          </ModalFooter>
        </Dialog>
      ) : null}

      {addOpen ? (
        <Dialog label={editing ? "Transaktion bearbeiten" : "Transaktion erfassen"} onClose={closeTransactionModal}>
          <ModalHeader
            title={editing ? "Transaktion bearbeiten" : "Transaktion erfassen"}
            description={editing ? "Die Änderung wird als Korrektur im Kassenbuch festgehalten." : undefined}
            closeDisabled={saving}
          />
          <form onSubmit={(event) => { event.preventDefault(); void addTransaction(); }} noValidate>
            <ModalBody className="ui-form">
              <Tabs label="Typ" value={newType} onChange={setNewType} items={[{ value: "Einnahme", label: "Einnahme" }, { value: "Ausgabe", label: "Ausgabe" }]} />
              <Field label="Betrag">
                <span className="ui-input-wrap">
                  <input className="ui-input" data-size="xl" inputMode="decimal" placeholder="0,00" value={newAmount} onChange={(event) => setNewAmount(event.target.value)} />
                  <span className="ui-input-suffix" aria-hidden="true">€</span>
                </span>
              </Field>
              <Field label="Bezeichnung">
                <input className="ui-input" placeholder="z. B. Sponsoring Schule" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} />
              </Field>
              <div className="ui-field-grid">
                <Field
                  label="Kasse"
                  span={newType === "Einnahme" ? 2 : undefined}
                  hint={editing ? "Die Kasse einer gebuchten Transaktion kann nicht geändert werden." : undefined}
                >
                  <select
                    className="ui-input"
                    value={editing?.walletId ?? selectedCashRegisterId}
                    disabled={Boolean(editing)}
                    onChange={(event) => setSelectedCashRegisterId(event.target.value)}
                  >
                    {cashRegisters.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                  </select>
                </Field>
                {/* Income is always booked as sales, so only expenses ask for a category. */}
                {newType === "Ausgabe" ? (
                  <Field label="Kategorie">
                    <select className="ui-input" value={newCategory} onChange={(event) => setNewCategory(event.target.value as Category)}>
                      {CATEGORIES.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </Field>
                ) : null}
              </div>
              {editing ? (
                <Field label="Grund der Korrektur">
                  <textarea className="ui-input" rows={3} placeholder="z. B. Betrag auf dem Beleg war falsch" value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} />
                </Field>
              ) : null}
              {formError ? <Alert tone="danger">{formError}</Alert> : null}
            </ModalBody>
            <ModalFooter>
              <ModalCancel disabled={saving} />
              <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
                {saving ? "Wird gespeichert …" : editing ? "Korrektur speichern" : "Hinzufügen"}
              </Button>
            </ModalFooter>
          </form>
        </Dialog>
      ) : null}

      {selected ? (
        <Dialog label="Transaktionsdetails" onClose={() => setSelected(null)}>
          <ModalHeader title={selected.title} closeLabel="Details schließen" />
          <ModalBody>
            <div className="ui-hero-value" data-size="modal">{signedEuro(selected.amount)}</div>
            <Facts
              items={[
                { label: "Datum", value: selected.date },
                { label: "Kategorie", value: selected.category },
                { label: "Kasse", value: selected.account },
                ...(selected.createdByName ? [{ label: "Erfasst von", value: selected.createdByName }] : []),
                { label: "Beleg", value: selected.receipt ?? "Kein Beleg" },
                ...(selected.receipt ? [{ label: "Prüfstatus", value: <Status tone={reviewTone(selected.reviewStatus)}>{selected.reviewStatus}</Status> }] : []),
              ]}
            />
          </ModalBody>
          {selected.canDelete || selected.canEdit || selected.receiptId ? (
            <ModalFooter>
              {selected.canDelete ? <Button variant="danger" data-push="start" onClick={() => openArchive(selected)}>Löschen</Button> : null}
              {selected.receiptId ? (
                <Button onClick={() => { const target = selected; setSelected(null); void openReceiptReview(target); }}>
                  {selected.reviewStatus === "Zu prüfen" ? "Beleg prüfen" : "Beleg ansehen"}
                </Button>
              ) : null}
              {selected.canEdit ? <Button variant="primary" onClick={() => openEdit(selected)}>Bearbeiten</Button> : null}
            </ModalFooter>
          ) : null}
        </Dialog>
      ) : null}

      {receiptReviewTarget ? (
        <ReceiptReviewDialog
          receipt={receiptReviewTarget.receipt}
          previewUrl={receiptPreviewUrl}
          previewLoading={receiptPreviewLoading}
          previewError={receiptPreviewError}
          saving={saving}
          error={receiptReviewError}
          onClose={() => setReceiptReviewTarget(null)}
          onDecision={(decision) => { void decideReceiptReview(decision); }}
        />
      ) : null}

      {archiveTarget ? (
        <Dialog label="Transaktion archivieren" size="sm" onClose={() => { if (!saving) setArchiveTarget(null); }}>
          <ModalHeader title="Transaktion archivieren?" description="Die Buchung bleibt im Prüfprotokoll erhalten und wird aus den aktiven Summen entfernt." closeDisabled={saving} />
          <ModalBody className="ui-form">
            <Field label="Grund">
              <textarea className="ui-input" rows={3} placeholder="Warum soll die Transaktion archiviert werden?" value={archiveReason} onChange={(event) => setArchiveReason(event.target.value)} />
            </Field>
            {actionError ? <Alert tone="danger">{actionError}</Alert> : null}
          </ModalBody>
          <ModalFooter>
            <ModalCancel disabled={saving} />
            <Button variant="danger" onClick={confirmArchiveTransaction} disabled={saving || !archiveReason.trim()} aria-busy={saving}>
              {saving ? "Wird archiviert …" : "Archivieren"}
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}
    </Page>
  );
}
