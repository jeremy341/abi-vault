"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Filter, Plus, ReceiptText, Search } from "lucide-react";
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  DateField,
  DateMark,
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
  Select,
  SkeletonRows,
  Status,
  Tabs,
  type Tone,
} from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { BankInbox } from "@/components/accounts/BankInbox";
import { berlinBookingDate, readBookingDraft } from "@/features/finance/manual/booking-draft";
import { ReceiptPicker } from "@/components/receipts/ReceiptPicker";
import { AttachReceipt } from "@/components/receipts/AttachReceipt";
import { Dialog } from "@/components/ui/dialog";
import { Pagination } from "@/components/ui/pagination";
import { LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import { getDashboardSnapshot } from "@/features/finance/actions/queries";
import { createManualTransactionFromUi } from "@/features/finance/actions/manual-ui";
import { archiveTransaction as archiveTransactionAction, correctTransactionFromUi } from "@/features/finance/actions/corrections";
import { cachedFinanceQuery, getFinanceCacheState, invalidateFinanceQuery, subscribeFinanceQuery } from "@/lib/finance/client-cache";
import { RowActionMenu } from "@/components/ui/row-actions";
import { createReceiptDownloadUrl, reviewReceipt, uploadReceipt } from "@/features/receipts/actions/receipts";
import { ReceiptReviewDialog, type ReceiptReviewDecision, type ReceiptReviewDialogReceipt } from "@/features/receipts/components/ReceiptReviewDialog";
import { parseEuroToMinor } from "@/lib/finance/money";
import { formatEuro } from "@/lib/ledger/format";
import { groupByMonth } from "@/lib/ledger/group";

const PAGE_SIZE = 25;
const CATEGORIES = ["Material", "Sonstiges", "Veranstaltung"] as const;

type Category = "Material" | "Sonstiges" | "Veranstaltung";
type ReceiptFilter = "Alle" | "Vorhanden" | "Fehlt";
type ReceiptMissingFilter = "Alle" | "Beleg fehlt" | "Pflichtbeleg fehlt";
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
  uploadedById?: string | null;
  uploadedByMe?: boolean;
  needsOtherReviewer?: boolean;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  receiptMissing?: boolean;
  daysOpen?: number | null;
  receiptReminderDays?: number;
  createdByName: string | null;
  createdAt: string;
  account: AccountFilter;
  walletId: string | null;
  type: "income" | "expense" | "transfer";
  createdBy: string | null;
  canEdit: boolean;
  canDelete: boolean;
  fromBank: boolean;
  canAttach: boolean;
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
  uploadedById?: string | null;
  uploadedByMe?: boolean;
  needsOtherReviewer?: boolean;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  receiptMissing?: boolean;
  daysOpen?: number | null;
  receiptReminderDays?: number;
  createdByName: string | null;
  createdAt: string;
  account: string;
  walletId: string | null;
  createdBy: string | null;
  canEdit: boolean;
  canDelete: boolean;
  fromBank?: boolean;
  canAttach?: boolean;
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
    uploadedById: item.uploadedById,
    uploadedByMe: item.uploadedByMe,
    needsOtherReviewer: item.needsOtherReviewer,
    reviewedByName: item.reviewedByName,
    reviewedAt: item.reviewedAt,
    receiptMissing: item.receiptMissing,
    daysOpen: item.daysOpen,
    receiptReminderDays: item.receiptReminderDays,
    createdByName: item.createdByName,
    createdAt: item.createdAt,
    account: item.account,
    walletId: item.walletId,
    type: item.type,
    createdBy: item.createdBy,
    canEdit: item.canEdit,
    canDelete: item.canDelete,
    fromBank: Boolean(item.fromBank),
    canAttach: Boolean(item.canAttach),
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
/* "26.11.2026" back to "2026-11-26". */
const isoDay = (value: string) => value.split(".").reverse().join("-");
const euro = (amount: number) => formatEuro(toCents(amount));
const signedEuro = (amount: number) => formatEuro(toCents(amount), { sign: "always" });
const reviewTone = (status: string): Tone => (status === "Geprüft" ? "success" : status === "Ungültig" ? "danger" : "warning");
function receiptMissingLabel(transaction: Pick<Transaction, "receiptMissing" | "daysOpen" | "receiptReminderDays">) {
  if (!transaction.receiptMissing) return null;
  if (transaction.daysOpen === null || transaction.daysOpen === undefined || transaction.daysOpen < (transaction.receiptReminderDays ?? 7)) return "Beleg fehlt";
  return `Beleg fehlt seit ${transaction.daysOpen} ${transaction.daysOpen === 1 ? "Tag" : "Tagen"}`;
}

function receiptReminderIsDue(transaction: Pick<Transaction, "receiptMissing" | "daysOpen" | "receiptReminderDays">) {
  return Boolean(transaction.receiptMissing)
    && transaction.daysOpen !== null
    && transaction.daysOpen !== undefined
    && transaction.daysOpen >= (transaction.receiptReminderDays ?? 7);
}

export default function TransactionsPage() {
  const search = useSearchParams().toString();
  const { can } = useAccess();
  const mayCreate = can("createTransactions");
  const committee = can("viewOperationalTransactions");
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
  const [notice, setNotice] = useState("");
  const [bookedAt, setBookedAt] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [savedBookingId, setSavedBookingId] = useState<string | null>(null);
  const [checkReceipt, setCheckReceipt] = useState(false);
  const [uncertainSave, setUncertainSave] = useState(false);
  const submitting = useRef(false);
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
      setSelectedCashRegisterId((current: string) => nextWallets.some((wallet) => wallet.id === current) ? current : nextWallets[0]?.id || "");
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
  const [receiptMissingFilter, setReceiptMissingFilter] = useState<ReceiptMissingFilter>("Alle");
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("Alle");
  const [draftMinAmount, setDraftMinAmount] = useState("");
  const [draftMaxAmount, setDraftMaxAmount] = useState("");
  const [draftReceiptFilter, setDraftReceiptFilter] =
    useState<ReceiptFilter>("Alle");
  const [draftReviewFilter, setDraftReviewFilter] =
    useState<ReviewFilter>("Alle");
  const [draftCategory, setDraftCategory] = useState<"Alle" | Category>("Alle");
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
  const openCreate = useCallback((draft: ReturnType<typeof readBookingDraft> = null) => {
    setEditing(null);
    setFormError("");
    setNotice("");
    setNewTitle(draft?.title ?? "");
    setNewAmount(draft?.amount ?? "");
    setNewType(draft?.type ?? "Einnahme");
    setNewCategory("Sonstiges");
    setBookedAt(berlinBookingDate());
    setReceiptFile(null);
    setSavedBookingId(null);
    setUncertainSave(false);
    setCheckReceipt(false);
    idempotencyKey.current = null;
    setAddOpen(true);
  }, []);

  const handledSearch = useRef("");
  const loading = transactionsLoading || walletLoading;
  useEffect(() => {
    if (loading || loadError) return;
    const token = cacheScope + ":" + search;
    if (handledSearch.current === token) return;
    const timer = window.setTimeout(() => {
      handledSearch.current = token;
      const params = new URLSearchParams(search);
      const filter = params.get("filter");
      if (committee && filter) {
        setReceiptMissingFilter(filter === "receipt-missing" ? "Beleg fehlt" : filter === "receipt-absent" ? "Pflichtbeleg fehlt" : "Alle");
        setReviewFilter(filter === "receipt-review" ? "Zu prüfen" : filter === "receipt-rejected" ? "Ungültig" : "Alle");
        setPage(1);
      }
      if (params.get("action") === "new" && mayCreate && cashRegisters.length) {
        let draft: ReturnType<typeof readBookingDraft> = null;
        try {
          draft = readBookingDraft(sessionStorage.getItem("abi-vault:booking-draft"));
          sessionStorage.removeItem("abi-vault:booking-draft");
        } catch { /* Storage is optional; the booking form works without it. */ }
        openCreate(draft);
        const url = new URL(window.location.href);
        url.searchParams.delete("action");
        window.history.replaceState(window.history.state, "", url);
      } else if (params.has("transaction")) {
        const match = items.find((item) => String(item.id) === params.get("transaction"));
        if (match) setSelected(match);
        else setNotice("Diese Buchung ist hier nicht verfügbar.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [cacheScope, cashRegisters.length, committee, items, loadError, loading, mayCreate, openCreate, search]);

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
            (reviewFilter === "Alle" || (Boolean(item.receiptId) && item.reviewStatus === reviewFilter))
            && (receiptMissingFilter === "Alle" || (Boolean(item.receiptMissing) && (receiptMissingFilter !== "Pflichtbeleg fehlt" || !item.receiptId)))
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
      receiptMissingFilter,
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
  const missingReceiptCount = items.filter((item) => item.receiptMissing).length;
  const activeFilterCount = [
    query.trim() ? 1 : 0,
    category !== "Alle" ? 1 : 0,
    type !== "Alle" ? 1 : 0,
    start || end ? 1 : 0,
    minAmount || maxAmount ? 1 : 0,
    receiptFilter !== "Alle" ? 1 : 0,
    receiptMissingFilter !== "Alle" ? 1 : 0,
    reviewFilter !== "Alle" ? 1 : 0,
  ].reduce((sum, value) => sum + value, 0);
  const dialogFilterCount = [category !== "Alle", start || end, minAmount || maxAmount, receiptFilter !== "Alle", reviewFilter !== "Alle"].filter(Boolean).length;

  /* The cache subscription above puts the fresh list on screen. */
  function reloadBookings() {
    invalidateFinanceQuery("transactions", "wallets", "dashboard-snapshot", "report-snapshot", "report-kpis", "receipts");
    void cachedFinanceQuery("dashboard-snapshot", getDashboardSnapshot, { scope: cacheScope }).catch(() => {
      setLoadError("Die Transaktionen konnten nicht neu geladen werden.");
    });
  }

  function resetFilters() {
    setQuery("");
    setCategory("Alle");
    setDraftCategory("Alle");
    setType("Alle");
    setStart("");
    setEnd("");
    setDraftStart("");
    setDraftEnd("");
    setMinAmount("");
    setMaxAmount("");
    setReceiptFilter("Alle");
    setReceiptMissingFilter("Alle");
    setReviewFilter("Alle");
    setDraftMinAmount("");
    setDraftMaxAmount("");
    setDraftReceiptFilter("Alle");
    setDraftReviewFilter("Alle");
    setPage(1);
  }
  function openFilters() {
    setDraftCategory(category);
    setDraftStart(start);
    setDraftEnd(end);
    setDraftMinAmount(minAmount);
    setDraftMaxAmount(maxAmount);
    setDraftReceiptFilter(receiptFilter);
    setDraftReviewFilter(reviewFilter);
    setFilterOpen(true);
  }
  function applyFilters() {
    setCategory(draftCategory);
    setStart(draftStart);
    setEnd(draftEnd);
    setMinAmount(draftMinAmount);
    setMaxAmount(draftMaxAmount);
    setReceiptFilter(draftReceiptFilter);
    setReviewFilter(draftReviewFilter);
    setPage(1);
    setFilterOpen(false);
  }

  async function addTransaction() {
    if (submitting.current || saving) return;
    let amount = 0;
    try {
      amount = Number(parseEuroToMinor(newAmount)) / 100;
      if (!(amount > 0) || !Number.isFinite(amount)) throw new Error();
    } catch {
      setFormError("Bitte einen positiven Betrag mit höchstens zwei Nachkommastellen eingeben.");
      return;
    }
    if (!newTitle.trim() || (!editing && !savedBookingId && !selectedCashRegisterId) || (editing && !correctionReason.trim())) {
      setFormError(editing ? "Bitte Bezeichnung, Betrag und Korrekturgrund ausfüllen." : "Bitte Kasse, Bezeichnung und Betrag vollständig ausfüllen.");
      return;
    }
    if (!editing && !bookedAt) {
      setFormError("Bitte ein gültiges Buchungsdatum eingeben.");
      return;
    }
    submitting.current = true;
    setSaving(true);
    setFormError("");
    try {
      idempotencyKey.current ??= `ui-${crypto.randomUUID()}`;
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
      let transactionId = savedBookingId;
      if (!transactionId) {
        const persisted = await createManualTransactionFromUi({
          title: newTitle.trim(), amount: newAmount,
          direction: newType === "Einnahme" ? "income" : "expense",
          categoryName: newType === "Einnahme" ? "Verkäufe" : newCategory,
          walletId: selectedCashRegisterId, bookedAt, idempotencyKey: idempotencyKey.current,
        });
        if (!persisted.ok) {
          const message: Record<string, string> = {
            INVALID_INPUT: "Bitte die Angaben zur Buchung prüfen.",
            INVALID_AMOUNT: "Bitte einen positiven Betrag mit höchstens zwei Nachkommastellen eingeben.",
            PERIOD_NOT_OPEN: "Der Monat für dieses Buchungsdatum ist gesperrt.",
            PERIOD_NOT_FOUND: "Für diesen Monat ist keine Buchungsperiode eingerichtet.",
            ACCOUNT_SETUP_INCOMPLETE: "Kasse oder Kategorie ist nicht mehr verfügbar.",
          };
          setFormError(message[persisted.error] ?? "Die Transaktion konnte nicht gespeichert werden.");
          return;
        }
        transactionId = persisted.id;
        setSavedBookingId(transactionId);
        setUncertainSave(false);
        reloadBookings();
      }
      if (checkReceipt) {
        // A dropped upload response is not proof of failure. Read the persisted
        // booking before allowing another upload of the same file.
        try {
          const fresh = await getDashboardSnapshot();
          const item = fresh.ok ? fresh.transactions.find((row) => row.id === transactionId) : null;
          if (!item) {
            setFormError("Belegstatus nicht abrufbar. Prüfe ihn später in den Buchungsdetails.");
            return;
          }
          if (item.receiptId) {
            setAddOpen(false);
            setSelected(mapTransaction(item));
            reloadBookings();
            return;
          }
          setCheckReceipt(false);
          setFormError("An dieser Buchung ist kein Beleg hinterlegt. Du kannst den Upload erneut versuchen.");
        } catch {
          setFormError("Belegstatus nicht abrufbar. Prüfe ihn später in den Buchungsdetails.");
        }
        return;
      }
      if (receiptFile) {
        const data = new FormData();
        data.set("file", receiptFile);
        data.set("transactionId", transactionId);
        try {
          const uploaded = await uploadReceipt(data);
          if (!uploaded.success) {
            setFormError(uploaded.error.message);
            return;
          }
        } catch {
          setCheckReceipt(true);
          setFormError("Der Belegupload konnte nicht bestätigt werden. Prüfe zuerst, ob der Beleg bereits gespeichert ist.");
          return;
        }
        reloadBookings();
      }
      setNotice(receiptFile ? "Buchung und Beleg gespeichert." : "Buchung gespeichert.");
      setAddOpen(false);
      setPage(1);
      idempotencyKey.current = null;
    } catch {
      setUncertainSave(true);
      setFormError("Speichern konnte nicht bestätigt werden. Erneut versuchen, ohne eine zweite Buchung anzulegen.");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  function openEdit(transaction: Transaction) {
    idempotencyKey.current = null;
    setUncertainSave(false);
    setSavedBookingId(null);
    setReceiptFile(null);
    setCheckReceipt(false);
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
    if (savedBookingId) setNotice("Die Buchung ist gespeichert. Du kannst den Beleg in den Details hinzufügen.");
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
          needsOtherReviewer: Boolean(transaction.needsOtherReviewer),
          createdByName: transaction.createdByName,
          createdAt: transaction.createdAt,
          uploadedByName: transaction.uploadedById ? (transaction.uploadedByMe ? "Du" : undefined) : undefined,
          reviewedByName: transaction.reviewedByName,
          reviewedAt: transaction.reviewedAt,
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
        setReceiptReviewError(result.error.code === "FOUR_EYES_REQUIRED"
          ? "Dieser Beleg muss von einer zweiten Person geprüft werden."
          : result.error.message);
        return;
      }
      const nextStatus = decision === "approved" ? "Geprüft" : decision === "rejected" ? "Ungültig" : "Zu prüfen";
      setItems((current) => current.map((item) => item.receiptId === receiptReviewTarget.id ? {
        ...item,
        reviewStatus: nextStatus,
        ...(decision === "approved" ? { receiptMissing: false, daysOpen: null } : {}),
      } : item));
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

  const monthGroups = groupByMonth(visible, (item) => parseDate(item.date));
  const canCreate = !loading && Boolean(selectedCashRegisterId) && !loadError;
  const noWallet = !loading && !loadError && !cashRegisters.length;
  const firstWallet = can("manageWallets") ? (
    <ButtonLink variant="primary" href="/dashboard/funds?action=new&from=booking">Erste Kasse anlegen</ButtonLink>
  ) : undefined;
  const unavailable = Boolean(loadError) && !items.length;
  const total = (value: number) => (unavailable ? "–" : euro(value));

  return (
    <Page
      title="Transaktionen"
      aria-busy={loading}
      actions={mayCreate && !noWallet ? (
        <Button variant="primary" onClick={() => openCreate()} disabled={!canCreate}>
          <Plus aria-hidden="true" /> Transaktion erfassen
        </Button>
      ) : undefined}
    >
      <LoadingStatus loading={loading} label="Transaktionen werden geladen…" />
      {refreshing && !loading ? <span className="sr-only" role="status">Transaktionen werden aktualisiert…</span> : null}
      {loadError ? <Alert tone="danger">{loadError}</Alert> : null}

      {notice ? <Alert>{notice}</Alert> : null}
      {noWallet ? (
        <Card><EmptyState title="Noch keine Kasse" icon={<ReceiptText />}
          description={firstWallet ? "Lege zuerst eine Kasse an, um Einnahmen und Ausgaben zu buchen." : "Bitte den Finanzausschuss, zuerst eine Kasse anzulegen."}
          action={firstWallet} /></Card>
      ) : null}

      <Metrics aria-label="Summen aller Buchungen">
        <Metric label="Einnahmen" value={<LoadingText loading={loading}>{total(totalIncome)}</LoadingText>} />
        <Metric label="Ausgaben" value={<LoadingText loading={loading}>{total(totalExpense)}</LoadingText>} />
        <Metric label="Saldo" value={<LoadingText loading={loading}>{total(netBalance)}</LoadingText>} />
      </Metrics>

      {can("manageWallets") ? (
        <BankInbox
          bookings={items.map((item) => ({ id: String(item.id), title: item.title, amountMinor: toCents(item.amount), date: isoDay(item.date), fromBank: item.fromBank }))}
          onBooked={reloadBookings}
        />
      ) : null}

      <div className="ui-toolbar">
        <label className="ui-input-wrap">
          <Search aria-hidden="true" />
          <input
            className="ui-input"
            type="search"
            aria-label="Transaktionen durchsuchen"
            placeholder="Suchen …"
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
        {committee ? (
          <Tabs
            label="Belegstatus"
            value={receiptMissingFilter}
            onChange={(value) => { setReceiptMissingFilter(value); setPage(1); }}
            items={[
              { value: "Alle", label: "Alle Buchungen" },
              { value: "Beleg fehlt", label: "Ohne geprüften Pflichtbeleg", count: missingReceiptCount },
              ...(receiptMissingFilter === "Pflichtbeleg fehlt" ? [{ value: "Pflichtbeleg fehlt" as const, label: "Pflichtbeleg fehlt" }] : []),
            ]}
          />
        ) : null}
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
              action={mayCreate && !noWallet ? <Button variant="primary" onClick={() => openCreate()} disabled={!canCreate}>Transaktion erfassen</Button> : undefined}
            />
          )}
        </Card>
      ) : (
        monthGroups.map((group) => (
          <Section key={group.key} title={group.label}>
            <Card flush clip>
              <List>
                {group.items.map((transaction) => (
                  <Row
                    key={transaction.id}
                    className="ui-row-detail"
                    onClick={() => setSelected(transaction)}
                    leading={<DateMark date={parseDate(transaction.date)} />}
                    title={transaction.title}
                    subtitle={
                      <>
                        {transaction.category} · {transaction.account}
                        {transaction.createdByName ? <span className="ui-wide-only"> · {transaction.createdByName}</span> : null}
                      </>
                    }
                    trailing={
                      <>
                        <span className="ui-amount" data-tone={transaction.amount >= 0 ? "in" : undefined}>{signedEuro(transaction.amount)}</span>
                        <span className="finance-transaction-statuses">
                          {receiptMissingLabel(transaction) ? <Status tone={receiptReminderIsDue(transaction) ? "danger" : "warning"}>{receiptMissingLabel(transaction)}</Status> : null}
                          {transaction.receipt
                            ? transaction.reviewStatus === "Geprüft"
                              ? <span className="ui-label-muted">Geprüft</span>
                              : <Status tone={reviewTone(transaction.reviewStatus)}>{transaction.reviewStatus}</Status>
                            : !transaction.receiptMissing ? <span className="ui-label-muted">Ohne Beleg</span> : null}
                        </span>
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
        <Dialog dialogClassName="finance-dialog" label="Transaktionen filtern" onClose={() => setFilterOpen(false)}>
          <ModalHeader title="Filter" closeLabel="Filter schließen" />
          <ModalBody className="ui-form">
            <div className="ui-field-grid">
              <Field label="Kategorie" span={2}>
                <Select
                  aria-label="Kategorie"
                  value={draftCategory}
                  onChange={setDraftCategory}
                  options={[{ value: "Alle", label: "Alle Kategorien" }, ...CATEGORIES.map((value) => ({ value, label: value }))]}
                />
              </Field>
              <Field label="Von">
                <DateField value={draftStart} onChange={setDraftStart} />
              </Field>
              <Field label="Bis">
                <DateField value={draftEnd} onChange={setDraftEnd} min={draftStart || undefined} />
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
        <Dialog dialogClassName="finance-dialog" label={editing ? "Transaktion bearbeiten" : "Transaktion erfassen"} onClose={closeTransactionModal}>
          <ModalHeader
            title={editing ? "Transaktion bearbeiten" : "Transaktion erfassen"}
            description={editing ? "Die Änderung wird als Korrektur im Kassenbuch festgehalten." : "Eine Einnahme oder Ausgabe im Kassenbuch festhalten. Es wird kein Geld überwiesen."}
            closeDisabled={saving}
          />
          <form onSubmit={(event) => { event.preventDefault(); void addTransaction(); }} noValidate>
            <ModalBody className="ui-form">
              {savedBookingId ? (
                <Alert tone="success">Buchung gespeichert. Du kannst den Beleg hinzufügen, ohne erneut zu buchen.</Alert>
              ) : null}
              {savedBookingId ? <Facts items={[
                { label: "Buchung", value: newTitle }, { label: "Betrag", value: newAmount + " €" },
                { label: "Buchungsdatum", value: displayDate(fromIso(bookedAt)) },
              ]} /> : <fieldset disabled={saving || uncertainSave} className="ui-form" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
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
                    <Select
                      aria-label="Kasse"
                      value={editing?.walletId ?? selectedCashRegisterId}
                      disabled={Boolean(editing) || saving || uncertainSave}
                      onChange={setSelectedCashRegisterId}
                      options={cashRegisters.map((option) => ({ value: option.id, label: option.name }))}
                    />
                  </Field>
                  {/* Income is always booked as sales, so only expenses ask for a category. */}
                  {newType === "Ausgabe" ? (
                    <Field label="Kategorie">
                      <Select aria-label="Kategorie" value={newCategory} onChange={setNewCategory} options={CATEGORIES.map((value) => ({ value, label: value }))} />
                    </Field>
                  ) : null}
                </div>
                {!editing ? (
                  <Field label="Buchungsdatum"><DateField aria-label="Buchungsdatum" value={bookedAt} onChange={setBookedAt} /></Field>
                ) : null}
                {editing ? (
                  <Field label="Grund der Korrektur">
                    <textarea className="ui-input" rows={3} placeholder="z. B. Betrag auf dem Beleg war falsch" value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} />
                  </Field>
                ) : null}
              </fieldset>}
              {!editing && can("uploadReceipts") ? (
                <div className="ui-field">
                  <span className="ui-label">Beleg (optional)</span>
                  <ReceiptPicker file={receiptFile} disabled={saving || uncertainSave || checkReceipt} onChange={(file) => { setReceiptFile(file); setFormError(""); }} />
                </div>
              ) : null}
              {formError ? <Alert tone="danger">{formError}</Alert> : null}
            </ModalBody>
            <ModalFooter>
              <ModalCancel disabled={saving}>{savedBookingId ? "Schließen" : "Abbrechen"}</ModalCancel>
              <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
                {saving ? (savedBookingId && receiptFile ? "Beleg wird hochgeladen …" : "Wird gespeichert …") : checkReceipt ? "Belegstatus prüfen" : savedBookingId ? (receiptFile ? "Beleg erneut hochladen" : "Fertig") : uncertainSave ? "Erneut versuchen" : editing ? "Korrektur speichern" : "Buchung speichern"}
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
                ...(selected.fromBank ? [{ label: "Herkunft", value: "Von der Bank übernommen" }] : []),
                ...(selected.createdByName ? [{ label: "Erfasst von", value: selected.createdByName }] : []),
                { label: "Beleg", value: selected.receiptMissing ? <Status tone={receiptReminderIsDue(selected) ? "danger" : "warning"}>{receiptMissingLabel(selected)}</Status> : selected.receipt ?? "Kein Beleg" },
                ...(selected.receiptMissing && selected.daysOpen !== null && selected.daysOpen !== undefined
                  ? [{ label: "Fehlt seit", value: `${selected.daysOpen} ${selected.daysOpen === 1 ? "Tag" : "Tagen"}` }]
                  : []),
                ...(selected.receipt ? [{ label: "Prüfstatus", value: <Status tone={reviewTone(selected.reviewStatus)}>{selected.reviewStatus}</Status> }] : []),
              ]}
            />
            {!selected.receiptId && selected.canAttach ? (
              <AttachReceipt
                key={selected.id}
                transactionId={String(selected.id)}
                onAttached={() => { setSelected(null); reloadBookings(); }}
              />
            ) : null}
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
