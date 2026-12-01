"use client";

import { useSearchParams } from "next/navigation";
import { useAccess } from "@/components/auth/AccessProvider";
import { ChangeEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useAuth } from "@clerk/nextjs";
import { Check, ChevronsUpDown, FileText, Search, Upload, X } from "lucide-react";
import { Alert, Button, Card, DateMark, EmptyState, Field, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Page, Row, Select, SkeletonRows, Status, Tabs, Tile, type Tone } from "@/components/kit";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import { Pagination } from "@/components/ui/pagination";
import { ModalSkeleton } from "@/components/ui/modal-skeleton";
import { LoadingStatus } from "@/components/ui/loading-state";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  getDashboardSnapshot,
  listReceiptsForCurrentOrganization,
} from "@/features/finance/actions/queries";
import { createReceiptDownloadUrl, reviewReceipt, uploadReceipt } from "@/features/receipts/actions/receipts";
import { archiveReceipt, updateReceiptMetadata } from "@/features/receipts/actions/receipts";
import { cachedFinanceQuery, getFinanceCacheState, invalidateFinanceQuery, subscribeFinanceQuery } from "@/lib/finance/client-cache";
import { RowActionMenu } from "@/components/ui/row-actions";
import { ReceiptReviewDialog, type ReceiptReviewDecision } from "@/features/receipts/components/ReceiptReviewDialog";

const PAGE_SIZE = 24;

type ReceiptStatus = "Geprüft" | "Zu prüfen" | "Ungültig" | "Ohne Zuordnung";
type Receipt = {
  id: number | string;
  file: string;
  type: string;
  size: string;
  transaction: string;
  kind: string;
  date: string;
  amount: number;
  status: ReceiptStatus;
  transactionId: string | null;
  canEdit: boolean;
  canDelete: boolean;
  uploadedByName: string;
  uploadedAt: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  uploadedById: string | null;
  uploadedByMe: boolean;
  needsOtherReviewer: boolean;
  createdByName: string | null;
  createdAt: string | null;
};

function formatReceiptDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

type ServerReceipt = {
  id: string;
  file: string;
  type: string;
  sizeBytes: number;
  transaction: string;
  transactionId: string | null;
  assigned: boolean;
  date: string;
  amountMinor: string;
  status: string;
  canEdit: boolean;
  canDelete: boolean;
  uploadedByName: string;
  uploadedAt: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  uploadedById: string;
  uploadedByMe: boolean;
  needsOtherReviewer: boolean;
  createdByName: string | null;
  createdAt: string | null;
};

function mapReceipt(item: ServerReceipt): Receipt {
  return {
    id: item.id,
    file: item.file,
    type: item.type,
    size: `${Math.round(item.sizeBytes / 1024)} KB`,
    transaction: item.transaction,
    transactionId: item.transactionId,
    kind: "",
    date: item.date ? formatReceiptDate(item.date) : formatReceiptDate(new Date().toISOString()),
    amount: Number(item.amountMinor) / 100,
    status: item.status === "approved" ? "Geprüft" : item.status === "rejected" ? "Ungültig" : !item.assigned ? "Ohne Zuordnung" : "Zu prüfen",
    canEdit: item.canEdit,
    canDelete: item.canDelete,
    uploadedByName: item.uploadedByName,
    uploadedAt: item.uploadedAt,
    reviewedByName: item.reviewedByName,
    reviewedAt: item.reviewedAt,
    uploadedById: item.uploadedById,
    uploadedByMe: item.uploadedByMe,
    needsOtherReviewer: item.needsOtherReviewer,
    createdByName: item.createdByName,
    createdAt: item.createdAt,
  };
}

const statusOptions = [
  "Alle",
  "Geprüft",
  "Zu prüfen",
  "Ungültig",
  "Ohne Zuordnung",
] as const;
const statusKeys = { Alle: "", "Geprüft": "approved", "Zu prüfen": "pending", Ungültig: "rejected", "Ohne Zuordnung": "unassigned" } as const;

function updateReceiptUrl(key: "status" | "action", value?: string) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(null, "", url);
}

const periodOptions = [
  "Alle",
  "Dieser Monat",
  "Letzter Monat",
  "Dieses Jahr",
] as const;


type TransactionOption = {
  value: string;
  label: string;
  date: string;
  amount: string;
};

function TransactionCombobox({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: readonly TransactionOption[];
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const selected = options.find((option) => option.value === value);
  const filteredOptions = options.filter((option) =>
    `${option.label} ${option.date} ${option.amount}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  return (
    <div className="ui-field">
      <span className="ui-label">Transaktion zuordnen</span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<button type="button" className="ui-input ui-combobox-trigger" aria-expanded={open} aria-label="Transaktion auswählen" />}>
          <span>{selected?.label || "Transaktion auswählen"}</span>
          <ChevronsUpDown aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="start" side="bottom" sideOffset={6} collisionAvoidance={{ side: "shift", align: "shift", fallbackAxisSide: "none" }} className="ui-combobox finance-transaction-picker" aria-label="Transaktion auswählen" initialFocus={searchInput}>
          <label className="ui-input-wrap">
            <Search aria-hidden="true" />
            <input ref={searchInput} className="ui-input" aria-label="Transaktionen durchsuchen" placeholder="Name, Datum oder Betrag suchen …" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <div className="ui-combobox-list" role="listbox" aria-label="Verfügbare Transaktionen">
            {filteredOptions.length ? (
              filteredOptions.map((option) => (
                <button
                  key={option.value || "unassigned"}
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  className="ui-menu-item ui-combobox-option"
                  onClick={() => { onChange(option.value); setSearch(""); setOpen(false); }}
                >
                  <span className="ui-row-text">
                    <span className="ui-row-title">{option.label}</span>
                    <span className="ui-row-sub">{option.date || "Beleg später zuordnen"}</span>
                  </span>
                  {option.amount ? <span className="ui-amount">{option.amount}</span> : null}
                  {option.value === value ? <Check aria-hidden="true" /> : null}
                </button>
              ))
            ) : (
              <p className="ui-combobox-empty">Keine passende Transaktion gefunden.</p>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

const displayToDate = (value: string) => {
  const [day, month, year] = value.split(".").map(Number);
  return new Date(year, month - 1, day);
};

function formatAmount(amount: number) {
  return `${amount < 0 ? "−" : "+"}${Math.abs(amount).toLocaleString("de-DE", { minimumFractionDigits: 2 })} €`;
}

const statusTone = (status: ReceiptStatus): Tone | undefined =>
  status === "Geprüft" ? "success" : status === "Ungültig" ? "danger" : status === "Zu prüfen" ? "warning" : undefined;

export default function ReceiptsPage() {
  return <Suspense fallback={<Page title="Belege"><SkeletonRows label="Belege werden geladen…" /></Page>}><ReceiptList /></Suspense>;
}

function ReceiptList() {
  const params = useSearchParams();
  const status = statusOptions.find((option) => statusKeys[option] === params.get("status")) ?? "Alle";
  const { can } = useAccess();
  const mayUpload = can("uploadReceipts");
  const uploadIntent = mayUpload && params.get("action") === "upload";
  const { userId, orgId } = useAuth();
  const cacheScope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  const initialReceipts = getFinanceCacheState<Awaited<ReturnType<typeof listReceiptsForCurrentOrganization>>>("receipts", cacheScope);
  const [items, setItems] = useState<Receipt[]>(() => initialReceipts.data?.ok ? initialReceipts.data.items.map(mapReceipt) : []);
  const [loading, setLoading] = useState(!initialReceipts.data?.ok);
  const [refreshing, setRefreshing] = useState(Boolean(initialReceipts.data?.ok && !initialReceipts.fresh));
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("Alle");
  const [page, setPage] = useState(1);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const modalOpen = editModalOpen || uploadIntent;
  const [editingReceipt, setEditingReceipt] = useState<Receipt | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Receipt | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [fileName, setFileName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
  const filePreviewUrl = useMemo(
    () => selectedFile?.type.startsWith("image/") ? URL.createObjectURL(selectedFile) : null,
    [selectedFile],
  );
  const [transaction, setTransaction] = useState("");
  const [availableTransactions, setAvailableTransactions] =
    useState<readonly TransactionOption[]>([]);
  const [transactionsLoading, setTransactionsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [reviewTarget, setReviewTarget] = useState<Receipt | null>(null);
  const [reviewPreviewUrl, setReviewPreviewUrl] = useState<string | null>(null);
  const [reviewPreviewLoading, setReviewPreviewLoading] = useState(false);
  const [reviewPreviewError, setReviewPreviewError] = useState("");
  const [reviewError, setReviewError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const archiveIdempotencyKey = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    const applyResult = (result: Awaited<ReturnType<typeof listReceiptsForCurrentOrganization>>) => {
        if (!active) return;
        if (!result.ok) {
          setLoadError("Die Belege konnten nicht geladen werden.");
          return;
        }
        setItems(result.items.map(mapReceipt));
        setLoadError("");
      };
    const unsubscribe = subscribeFinanceQuery("receipts", (value) => applyResult(value as Awaited<ReturnType<typeof listReceiptsForCurrentOrganization>>), cacheScope);
    cachedFinanceQuery("receipts", listReceiptsForCurrentOrganization, { scope: cacheScope })
      .then(applyResult)
      .catch(() => {
        if (active) setLoadError("Die Belege konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) { setLoading(false); setRefreshing(false); }
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [cacheScope]);

  useEffect(() => {
    let active = true;
    cachedFinanceQuery("dashboard-snapshot", getDashboardSnapshot, { scope: cacheScope })
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setUploadError("Die Transaktionen konnten nicht geladen werden.");
          return;
        }
        setAvailableTransactions([
          { value: "", label: "Ohne Zuordnung", date: "", amount: "" },
          ...result.transactions.map((item) => ({
            value: item.id,
            label: item.title,
            date: item.date ? formatReceiptDate(item.date) : "",
            amount: `${Number(item.amountMinor) >= 0 ? "+" : "-"}${Math.abs(Number(item.amountMinor) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2 })} €`,
          })),
        ]);
      })
      .catch(() => {
        if (active) setUploadError("Die Transaktionen konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) setTransactionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cacheScope]);

  const filtered = useMemo(
    () =>
      items.filter((receipt) => {
        const needle = query.trim().toLowerCase();
        const monthKey = receipt.date.slice(3);
        const now = new Date();
        const keyFor = (offset: number) => {
          const date = new Date(now.getFullYear(), now.getMonth() + offset, 1);
          return `${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
        };
        return (
          (!needle ||
            `${receipt.file} ${receipt.transaction}`
              .toLowerCase()
              .includes(needle)) &&
          (status === "Alle" || receipt.status === status) &&
          (period === "Alle" ||
            (period === "Dieses Jahr"
              ? monthKey.endsWith(String(now.getFullYear()))
              : monthKey === keyFor(period === "Dieser Monat" ? 0 : -1)))
        );
      }),
    [items, period, query, status],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setFileName(file.name);
  }

  useEffect(() => () => {
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
  }, [filePreviewUrl]);

  function removeSelectedFile() {
    setSelectedFile(null);
    setImagePreviewOpen(false);
    setFileName("");
    setImagePreviewOpen(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  function openEditReceipt(receipt: Receipt) {
    setEditingReceipt(receipt);
    setFileName(receipt.file);
    setTransaction(receipt.transactionId ?? "");
    setUploadError("");
    setEditModalOpen(true);
  }

  function openArchiveReceipt(receipt: Receipt) {
    setArchiveTarget(receipt);
    setArchiveReason("");
    setActionError("");
    archiveIdempotencyKey.current = `archive-receipt-${receipt.id}-${crypto.randomUUID()}`;
  }

  async function openReviewReceipt(receipt: Receipt) {
    setReviewTarget(receipt);
    setReviewError("");
    setReviewPreviewUrl(null);
    setReviewPreviewError("");
    setReviewPreviewLoading(true);
    const result = await createReceiptDownloadUrl(receipt.id.toString());
    if (result.success) setReviewPreviewUrl(result.data.url);
    else setReviewPreviewError(result.error.message);
    setReviewPreviewLoading(false);
  }

  async function confirmReviewReceipt(decision: ReceiptReviewDecision) {
    if (!reviewTarget || saving) return;
    setSaving(true);
    setReviewError("");
    try {
      const result = await reviewReceipt({
        receiptId: reviewTarget.id.toString(),
        status: decision,
      });
      if (!result.success) {
        setReviewError(result.error.code === "FOUR_EYES_REQUIRED"
          ? "Dieser Beleg muss von einer zweiten Person geprüft werden."
          : result.error.message);
        return;
      }
      const nextStatus: ReceiptStatus = decision === "approved" ? "Geprüft" : decision === "rejected" ? "Ungültig" : "Zu prüfen";
      setItems((current) => current.map((item) => item.id === reviewTarget.id ? { ...item, status: nextStatus } : item));
      setReviewTarget(null);
      invalidateFinanceQuery("receipts", "transactions", "dashboard-snapshot", "report-snapshot", "report-kpis");
    } finally {
      setSaving(false);
    }
  }

  async function submitReceipt() {
    if (saving) return;
    if (editingReceipt) {
      if (!fileName.trim()) {
        setUploadError("Bitte einen Dateinamen eingeben.");
        return;
      }
      setSaving(true);
      setUploadError("");
      try {
        const result = await updateReceiptMetadata({
          receiptId: editingReceipt.id.toString(),
          fileName: fileName.trim(),
          transactionId: /^[0-9a-f-]{36}$/i.test(transaction) ? transaction : null,
        });
        if (!result.success) {
          setUploadError(result.error.message);
          return;
        }
        setItems((current) => current.map((item) => item.id === editingReceipt.id ? {
          ...item,
          file: fileName.trim(),
          transactionId: /^[0-9a-f-]{36}$/i.test(transaction) ? transaction : null,
          transaction: availableTransactions.find((option) => option.value === transaction)?.label ?? "Nicht zugeordnet",
          status: transaction ? item.status : "Ohne Zuordnung",
        } : item));
        invalidateFinanceQuery("receipts", "transactions", "dashboard-snapshot", "report-snapshot", "report-kpis");
        closeModal();
      } finally {
        setSaving(false);
      }
      return;
    }
    const file = fileInput.current?.files?.[0];
    if (!file) return;
    setSaving(true);
    setUploadError("");
    const formData = new FormData();
    formData.append("file", file);
    if (/^[0-9a-f-]{36}$/i.test(transaction)) formData.append("transactionId", transaction);
    try {
      const result = await uploadReceipt(formData);
      if (result.success) {
        invalidateFinanceQuery("receipts", "transactions", "dashboard-snapshot", "report-snapshot", "report-kpis");
        closeModal();
      } else {
        setUploadError("Der Beleg konnte nicht hochgeladen werden.");
      }
    } finally {
      setSaving(false);
    }
  }

  function closeModal() {
    setEditModalOpen(false);
    if (uploadIntent) updateReceiptUrl("action");
    setEditingReceipt(null);
    setFileName("");
    setSelectedFile(null);
    setTransaction("");
  }

  async function confirmArchiveReceipt() {
    if (!archiveTarget || saving || !archiveReason.trim()) return;
    setSaving(true);
    setActionError("");
    try {
      const result = await archiveReceipt({
        receiptId: archiveTarget.id.toString(),
        reason: archiveReason,
        idempotencyKey: archiveIdempotencyKey.current ?? `archive-receipt-${archiveTarget.id}`,
      });
      if (!result.success) {
        setActionError(result.error.message);
        return;
      }
      setItems((current) => current.filter((item) => item.id !== archiveTarget.id));
      setArchiveTarget(null);
      setArchiveReason("");
      archiveIdempotencyKey.current = null;
      invalidateFinanceQuery("receipts", "transactions", "dashboard-snapshot", "report-snapshot", "report-kpis");
    } finally {
      setSaving(false);
    }
  }

  const statusCount = (value: string) => (value === "Alle" ? items.length : items.filter((item) => item.status === value).length);
  const unavailable = Boolean(loadError) && !items.length;
  const openUpload = () => { if (mayUpload) { setUploadError(""); updateReceiptUrl("action", "upload"); } };
  const resetFilters = () => { setQuery(""); updateReceiptUrl("status"); setPeriod("Alle"); setPage(1); };

  return (
    <Page
      title="Belege"
      aria-busy={loading}
      actions={mayUpload ? (
        <Button variant="primary" onClick={openUpload} disabled={loading}>
          <Upload aria-hidden="true" /> Beleg hinzufügen
        </Button>
      ) : undefined}
    >
      <LoadingStatus loading={loading} label="Belege werden geladen…" />
      {refreshing && !loading ? <span className="sr-only" role="status">Belege werden aktualisiert…</span> : null}
      {loadError ? <Alert tone="danger">{loadError}</Alert> : null}

      <Tabs
        label="Belegstatus"
        value={status}
        onChange={(value) => { updateReceiptUrl("status", statusKeys[value as keyof typeof statusKeys]); setPage(1); }}
        items={statusOptions.map((option) => ({ value: option, label: option, count: loading || unavailable ? undefined : statusCount(option) }))}
      />

      <div className="ui-toolbar">
        <label className="ui-input-wrap">
          <Search aria-hidden="true" />
          <input
            className="ui-input"
            type="search"
            aria-label="Belege suchen"
            placeholder="Dateiname oder Transaktion suchen …"
            value={query}
            disabled={loading}
            onChange={(event) => { setQuery(event.target.value); setPage(1); }}
          />
        </label>
        <Select
          variant="toolbar"
          aria-label="Zeitraum"
          value={period}
          onChange={(value) => { setPeriod(value); setPage(1); }}
          options={periodOptions.map((option) => ({ value: option, label: option === "Alle" ? "Gesamter Zeitraum" : option }))}
        />
      </div>

      {loading && !items.length ? (
        <Card flush><SkeletonRows rows={4} label="Belege werden geladen…" /></Card>
      ) : unavailable ? null : !visible.length ? (
        <Card>
          {items.length ? (
            <EmptyState icon={<Search />} title="Keine Belege gefunden" description="Ändere die Suche oder setze die Filter zurück." action={<Button onClick={resetFilters}>Filter zurücksetzen</Button>} />
          ) : (
            <EmptyState icon={<FileText />} title="Noch keine Belege" description="Fotografiere einen Kassenbon oder lade eine Rechnung hoch." action={mayUpload ? <Button variant="primary" onClick={openUpload}>Beleg hinzufügen</Button> : undefined} />
          )}
        </Card>
      ) : (
        <Card flush clip>
          <List>
            {visible.map((receipt) => (
              <Row
                key={receipt.id}
                onClick={() => { void openReviewReceipt(receipt); }}
                leading={<DateMark date={displayToDate(receipt.date)} />}
                title={receipt.transactionId ? receipt.transaction : receipt.file}
                subtitle={[receipt.transactionId ? receipt.file : null, receipt.uploadedByName].filter(Boolean).join(" · ")}
                trailing={
                  <>
                    {receipt.transactionId ? <span className="ui-amount" data-tone={receipt.amount >= 0 ? "in" : undefined}>{formatAmount(receipt.amount)}</span> : null}
                    {receipt.status === "Zu prüfen" || receipt.status === "Ungültig"
                      ? <Status tone={statusTone(receipt.status)}>{receipt.status}</Status>
                      : <span className="ui-label-muted">{receipt.status}</span>}
                  </>
                }
                actions={
                  <RowActionMenu
                    label={receipt.file}
                    canEdit={receipt.canEdit}
                    canDelete={receipt.canDelete}
                    onEdit={() => openEditReceipt(receipt)}
                    onDelete={() => openArchiveReceipt(receipt)}
                    onReceipt={() => { void openReviewReceipt(receipt); }}
                    receiptLabel={receipt.status === "Zu prüfen" ? "Beleg prüfen" : "Beleg ansehen"}
                  />
                }
              />
            ))}
          </List>
        </Card>
      )}

      {filtered.length > PAGE_SIZE ? (
        <div className="ui-pager">
          <span>{(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} von {filtered.length}</span>
          <Pagination page={currentPage} pageCount={pageCount} onPageChange={(next) => { setPage(next); window.scrollTo({ top: 0 }); }} />
        </div>
      ) : null}

      {modalOpen ? (
        <Dialog dialogClassName="finance-dialog" label={editingReceipt ? "Beleg bearbeiten" : "Beleg hinzufügen"} onClose={closeModal}>
          <ModalHeader
            title={editingReceipt ? "Beleg bearbeiten" : "Beleg hinzufügen"}
            description={editingReceipt ? "Der Prüfstatus bleibt unverändert." : undefined}
            closeDisabled={saving}
          />
          <ModalBody className="ui-form">
            {!editingReceipt ? (
              <>
                <input ref={fileInput} type="file" accept=".pdf,image/jpeg,image/png" hidden onChange={handleFile} />
                {selectedFile ? (
                  <div className="ui-file">
                    {filePreviewUrl ? (
                      <button type="button" className="ui-file-thumb" onClick={() => setImagePreviewOpen(true)} aria-label={`Vorschau von ${selectedFile.name} öffnen`}>
                        <Image unoptimized width={96} height={96} src={filePreviewUrl} alt={`Vorschau von ${selectedFile.name}`} />
                      </button>
                    ) : <Tile><FileText /></Tile>}
                    <span className="ui-row-text">
                      <span className="ui-row-title">{selectedFile.name}</span>
                      <span className="ui-row-sub">{selectedFile.type === "application/pdf" ? "PDF-Dokument" : "Bilddatei"}</span>
                    </span>
                    <Button variant="ghost" size="sm" iconOnly onClick={removeSelectedFile} aria-label="Ausgewählte Datei entfernen"><X aria-hidden="true" /></Button>
                  </div>
                ) : (
                  <button type="button" className="ui-dropzone" onClick={() => fileInput.current?.click()}>
                    <Upload aria-hidden="true" />
                    <b>Foto oder Datei wählen</b>
                    <span>PDF, JPG oder PNG bis 5 MB</span>
                  </button>
                )}
              </>
            ) : null}
            <Field label="Dateiname">
              <input className="ui-input" placeholder="z. B. Rechnung_Mai_2026.pdf" value={fileName} onChange={(event) => setFileName(event.target.value)} />
            </Field>
            {transactionsLoading ? (
              <ModalSkeleton />
            ) : (
              <TransactionCombobox value={transaction} onChange={setTransaction} options={availableTransactions} />
            )}
            {uploadError ? <Alert tone="danger">{uploadError}</Alert> : null}
          </ModalBody>
          <ModalFooter>
            <ModalCancel disabled={saving} />
            <Button variant="primary" onClick={submitReceipt} disabled={saving} aria-busy={saving}>
              {saving ? (editingReceipt ? "Wird gespeichert …" : "Wird hochgeladen …") : editingReceipt ? "Änderungen speichern" : "Beleg hinzufügen"}
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}

      {imagePreviewOpen && filePreviewUrl && selectedFile ? (
        <Dialog
          label={`Vollansicht von ${selectedFile.name}`}
          overlayClassName="finance-receipt-preview"
          dialogClassName="finance-receipt-preview-panel"
          onClose={() => setImagePreviewOpen(false)}
        >
          <DialogCloseButton className="ui-lightbox-close" aria-label="Vorschau schließen">
            <X aria-hidden="true" />
          </DialogCloseButton>
          <Image unoptimized width={1600} height={1200} src={filePreviewUrl} alt={`Vollansicht von ${selectedFile.name}`} />
        </Dialog>
      ) : null}

      {archiveTarget ? (
        <Dialog label="Beleg archivieren" size="sm" onClose={() => { if (!saving) setArchiveTarget(null); }}>
          <ModalHeader title="Beleg archivieren?" description="Die Datei bleibt für die Nachvollziehbarkeit erhalten und wird aus der aktiven Liste entfernt." closeDisabled={saving} />
          <ModalBody className="ui-form">
            <Field label="Grund">
              <input className="ui-input" placeholder="Warum soll der Beleg archiviert werden?" value={archiveReason} onChange={(event) => setArchiveReason(event.target.value)} />
            </Field>
            {actionError ? <Alert tone="danger">{actionError}</Alert> : null}
          </ModalBody>
          <ModalFooter>
            <ModalCancel disabled={saving} />
            <Button variant="danger" onClick={confirmArchiveReceipt} disabled={saving || !archiveReason.trim()} aria-busy={saving}>
              {saving ? "Wird archiviert …" : "Archivieren"}
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}

      {reviewTarget ? (
        <ReceiptReviewDialog
          receipt={reviewTarget}
          previewUrl={reviewPreviewUrl}
          previewLoading={reviewPreviewLoading}
          previewError={reviewPreviewError}
          saving={saving}
          error={reviewError}
          onClose={() => setReviewTarget(null)}
          onDecision={(decision) => { void confirmReviewReceipt(decision); }}
        />
      ) : null}
    </Page>
  );
}
