"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { useAuth } from "@clerk/nextjs";
import {
  Check,
  ChevronsUpDown,
  Clock3,
  FileText,
  Link2,
  Search,
  Upload,
  X,
} from "lucide-react";
import styles from "./receipts.module.css";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import {
  FieldDropdown,
  type FieldDropdownOption,
} from "@/components/ui/field-dropdown";
import { Pagination } from "@/components/ui/pagination";
import { ModalSkeleton } from "@/components/ui/modal-skeleton";
import { LoadingCollection, LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useResponsivePageSize } from "@/hooks/use-responsive-page-size";
import { useFittedRowCount } from "@/hooks/use-fitted-row-count";
import { usePresentationMode } from "@/hooks/use-presentation-mode";
import phoneStyles from "./receipts-phone.module.css";
import {
  getDashboardSnapshot,
  listReceiptsForCurrentOrganization,
} from "@/features/finance/actions/queries";
import { createReceiptDownloadUrl, reviewReceipt, uploadReceipt } from "@/features/receipts/actions/receipts";
import { archiveReceipt, updateReceiptMetadata } from "@/features/receipts/actions/receipts";
import { cachedFinanceQuery, getFinanceCacheState, invalidateFinanceQuery, subscribeFinanceQuery } from "@/lib/finance/client-cache";
import { RowActionMenu } from "@/components/ui/row-actions";
import { ReceiptReviewDialog, type ReceiptReviewDecision } from "@/components/receipts/ReceiptReviewDialog";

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
  };
}

/*
const receipts: Receipt[] = [];
  {
    id: 1,
    file: "Rechnung_Abizeitung.pdf",
    type: "PDF",
    size: "245 KB",
    transaction: "Abizeitung Druckkosten",
    kind: "Ausgaben",
    date: "15.05.2026",
    amount: -1250,
    status: "Geprüft",
  },
  {
    id: 2,
    file: "Bon_Abiball.jpg",
    type: "JPG",
    size: "1,3 MB",
    transaction: "Abiball Deko",
    kind: "Ausgaben",
    date: "12.05.2026",
    amount: -86.5,
    status: "Geprüft",
  },
  {
    id: 3,
    file: "Rechnung_Busfahrt.pdf",
    type: "PDF",
    size: "312 KB",
    transaction: "Abifahrt Bus",
    kind: "Ausgaben",
    date: "10.05.2026",
    amount: -2400,
    status: "Geprüft",
  },
  {
    id: 4,
    file: "Rechnung_T-Shirts.pdf",
    type: "PDF",
    size: "198 KB",
    transaction: "T-Shirts Abijahrgang",
    kind: "Ausgaben",
    date: "08.05.2026",
    amount: -950,
    status: "Zu prüfen",
  },
  {
    id: 5,
    file: "Bon_Supermarkt.jpg",
    type: "JPG",
    size: "980 KB",
    transaction: "Abiball Verpflegung",
    kind: "Ausgaben",
    date: "07.05.2026",
    amount: -168.75,
    status: "Geprüft",
  },
  {
    id: 6,
    file: "Rechnung_DJ.pdf",
    type: "PDF",
    size: "276 KB",
    transaction: "Abiball DJ",
    kind: "Ausgaben",
    date: "05.05.2026",
    amount: -600,
    status: "Zu prüfen",
  },
  {
    id: 7,
    file: "Bon_Bäckerei.jpg",
    type: "JPG",
    size: "512 KB",
    transaction: "—",
    kind: "Nicht zugeordnet",
    date: "03.05.2026",
    amount: -54.2,
    status: "Ohne Zuordnung",
  },
  {
    id: 8,
    file: "Rechnung_Lichttechnik.pdf",
    type: "PDF",
    size: "341 KB",
    transaction: "Abiball Lichttechnik",
    kind: "Ausgaben",
    date: "28.04.2026",
    amount: -350,
    status: "Geprüft",
  },
  {
    id: 9,
    file: "Quittung_Deko.pdf",
    type: "PDF",
    size: "120 KB",
    transaction: "Dekoration Klassenraum",
    kind: "Ausgaben",
    date: "25.04.2026",
    amount: -96.4,
    status: "Geprüft",
  },
  {
    id: 10,
    file: "Bon_Getränke.jpg",
    type: "JPG",
    size: "760 KB",
    transaction: "Kuchenverkauf",
    kind: "Einnahmen",
    date: "22.04.2026",
    amount: 185.5,
    status: "Geprüft",
  },
  {
    id: 11,
    file: "Rechnung_Druck.pdf",
    type: "PDF",
    size: "288 KB",
    transaction: "Druck Nachzahlung",
    kind: "Ausgaben",
    date: "20.04.2026",
    amount: -75,
    status: "Geprüft",
  },
  {
    id: 12,
    file: "Bon_Material.jpg",
    type: "JPG",
    size: "640 KB",
    transaction: "Material Einkauf",
    kind: "Ausgaben",
    date: "18.04.2026",
    amount: -180,
    status: "Zu prüfen",
  },
  {
    id: 13,
    file: "Quittung_Spende.pdf",
    type: "PDF",
    size: "154 KB",
    transaction: "Spende Eltern",
    kind: "Einnahmen",
    date: "15.04.2026",
    amount: 250,
    status: "Geprüft",
  },
  {
    id: 14,
    file: "Rechnung_Bühne.pdf",
    type: "PDF",
    size: "402 KB",
    transaction: "Bühnenaufbau",
    kind: "Ausgaben",
    date: "12.04.2026",
    amount: -420,
    status: "Geprüft",
  },
  {
    id: 15,
    file: "Bon_Druckerei.jpg",
    type: "JPG",
    size: "890 KB",
    transaction: "Plakate",
    kind: "Ausgaben",
    date: "10.04.2026",
    amount: -120,
    status: "Geprüft",
  },
  {
    id: 16,
    file: "Rechnung_Raum.pdf",
    type: "PDF",
    size: "219 KB",
    transaction: "Raummiete",
    kind: "Ausgaben",
    date: "08.04.2026",
    amount: -300,
    status: "Zu prüfen",
  },
  {
    id: 17,
    file: "Bon_Blumen.jpg",
    type: "JPG",
    size: "438 KB",
    transaction: "Dekoration Abiball",
    kind: "Ausgaben",
    date: "06.04.2026",
    amount: -72.5,
    status: "Geprüft",
  },
];
*/

const statusOptions = [
  "Alle",
  "Geprüft",
  "Zu prüfen",
  "Ungültig",
  "Ohne Zuordnung",
] as const;
const periodOptions = [
  "Alle",
  "Dieser Monat",
  "Letzter Monat",
  "Dieses Jahr",
] as const;
/*
const transactionOptions = [
  { value: "", label: "Ohne Zuordnung", date: "", amount: "" },
  {
    value: "Abizeitung Druckkosten",
    label: "Abizeitung Druckkosten",
    date: "12.05.2024",
    amount: "-320,00 €",
  },
  {
    value: "Kuchenverkauf",
    label: "Kuchenverkauf",
    date: "11.05.2024",
    amount: "+185,50 €",
  },
  {
    value: "Dekoration Abiball",
    label: "Dekoration Abiball",
    date: "08.05.2024",
    amount: "-184,90 €",
  },
  {
    value: "Spende Eltern",
    label: "Spende Eltern",
    date: "07.05.2024",
    amount: "+250,00 €",
  },
  {
    value: "Abifahrt Bus",
    label: "Abifahrt Bus",
    date: "05.05.2024",
    amount: "-1.200,00 €",
  },
  {
    value: "T-Shirts Abijahrgang",
    label: "T-Shirts Abijahrgang",
    date: "03.05.2024",
    amount: "-950,00 €",
  },
] as const; */

function Dropdown({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  const dropdownOptions = options.map((option) => ({
    value: option,
    label: option === "Alle" ? `${ariaLabel}: Alle` : option,
  }));
  return (
    <FieldDropdown
      ariaLabel={ariaLabel}
      value={value}
      options={dropdownOptions as readonly FieldDropdownOption[]}
      onChange={onChange}
      className={styles.dropdown}
    />
  );
}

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
  const selected = options.find((option) => option.value === value);
  const filteredOptions = options.filter((option) =>
    `${option.label} ${option.date} ${option.amount}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  return (
    <label className={styles.formField}>
      <span>Transaktion zuordnen</span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              className={styles.comboboxTrigger}
              aria-expanded={open}
              aria-label="Transaktion auswählen"
            />
          }
        >
          <span>{selected?.label || "Transaktion auswählen"}</span>
          <ChevronsUpDown aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          side="bottom"
          sideOffset={6}
          collisionAvoidance={{
            side: "shift",
            align: "shift",
            fallbackAxisSide: "none",
          }}
          className={styles.comboboxContent}
        >
          <label className={styles.comboboxSearch}>
            <Search aria-hidden="true" />
            <span className="sr-only">Transaktionen durchsuchen</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, Datum oder Betrag suchen …"
            />
          </label>
          <div
            className={styles.comboboxList}
            role="listbox"
            aria-label="Verfügbare Transaktionen"
          >
            {filteredOptions.length ? (
              filteredOptions.map((option) => (
                <button
                  key={option.value || "unassigned"}
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  className={styles.comboboxOption}
                  onClick={() => {
                    onChange(option.value);
                    setSearch("");
                    setOpen(false);
                  }}
                >
                  <span>
                    <strong>{option.label}</strong>
                    {option.date ? (
                      <small>{option.date}</small>
                    ) : (
                      <small>Beleg später zuordnen</small>
                    )}
                  </span>
                  {option.amount ? (
                    <b
                      className={
                        option.amount.startsWith("+")
                          ? styles.positive
                          : styles.negative
                      }
                    >
                      {option.amount}
                    </b>
                  ) : null}
                  {option.value === value ? (
                    <Check
                      className={styles.comboboxCheck}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              ))
            ) : (
              <p className={styles.comboboxEmpty}>
                Keine passende Transaktion gefunden.
              </p>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </label>
  );
}

function formatAmount(amount: number) {
  return `${amount < 0 ? "-" : "+"}${Math.abs(amount).toLocaleString("de-DE", { minimumFractionDigits: 2 })} €`;
}

function PhoneReceiptsView({
  loading,
  receipts,
  query,
  onQueryChange,
  status,
  onStatusChange,
  period,
  onPeriodChange,
  page,
  pageCount,
  total,
  pendingCount,
  unassignedCount,
  rangeStart,
  rangeEnd,
  onPageChange,
  onEdit,
  onDelete,
  onReview,
}: {
  loading: boolean;
  receipts: Receipt[];
  query: string;
  onQueryChange: (value: string) => void;
  status: string;
  onStatusChange: (value: string) => void;
  period: string;
  onPeriodChange: (value: string) => void;
  page: number;
  pageCount: number;
  total: number;
  pendingCount: number;
  unassignedCount: number;
  rangeStart: number;
  rangeEnd: number;
  onPageChange: (page: number) => void;
  onEdit: (receipt: Receipt) => void;
  onDelete: (receipt: Receipt) => void;
  onReview: (receipt: Receipt) => void;
}) {
  return (
    <div className={phoneStyles.root} aria-busy={loading}>
      <div className={phoneStyles.statusTabs} role="group" aria-label="Belegstatus" data-ui-slot="view-tabs">
        {statusOptions.map((option) => (
          <button
            type="button"
            key={option}
            className={`${phoneStyles.statusTab} ${status === option ? phoneStyles.statusTabSelected : ""}`}
            aria-pressed={status === option}
            onClick={() => onStatusChange(option)}
          >
            {option}
          </button>
        ))}
      </div>

      <div className={phoneStyles.toolbar} data-ui-slot="toolbar">
        <label className={phoneStyles.search}>
          <Search aria-hidden="true" />
          <span className="sr-only">Belege suchen</span>
          <input
            value={query}
            disabled={loading}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Dateiname oder Transaktion …"
          />
        </label>
        <div className={phoneStyles.filterRow}>
          <Dropdown
            ariaLabel="Zeitraum"
            value={period}
            options={periodOptions}
            onChange={onPeriodChange}
          />
        </div>
      </div>

      <section className={phoneStyles.mainPanel} data-ui-slot="content">
        <header className={phoneStyles.listHeader} data-ui-slot="list-header">
          <span><LoadingText loading={loading}>{total} Dateien</LoadingText></span>
        </header>

        <div className={phoneStyles.rows} data-ui-slot="list-body">
        <LoadingCollection loading={loading} knownItemCount={receipts.length} emptyHeight="10rem" label="Belege werden geladen…">
          {receipts.length ? receipts.map((receipt) => (
          <article className={phoneStyles.row} key={receipt.id}>
            <FileText aria-hidden="true" />
            <span className={phoneStyles.rowMain}>
              <strong>{receipt.file}</strong>
              <small>Hochgeladen von {receipt.uploadedByName}</small>
              <span>
                {receipt.transaction === "—"
                  ? "Nicht zugeordnet"
                  : receipt.transaction}
              </span>
            </span>
            <span className={phoneStyles.rowSide}>
              <b
                className={
                  receipt.amount >= 0
                    ? phoneStyles.positive
                    : phoneStyles.negative
                }
              >
                {formatAmount(receipt.amount)}
              </b>
              <small
                className={
                  receipt.status === "Geprüft" ? "" : phoneStyles.review
                }
              >
                {receipt.status}
              </small>
            </span>
            <div className={phoneStyles.rowAction}>
              <RowActionMenu
                label={receipt.file}
                canEdit={receipt.canEdit}
                canDelete={receipt.canDelete}
                onEdit={() => onEdit(receipt)}
                onDelete={() => onDelete(receipt)}
                onReceipt={() => onReview(receipt)}
                receiptLabel={receipt.status === "Zu prüfen" ? "Beleg prüfen" : "Beleg ansehen"}
              />
            </div>
          </article>
          )) : <div className={phoneStyles.empty}>Keine Belege gefunden.</div>}
        </LoadingCollection>
        </div>

        <footer className={phoneStyles.footer} data-ui-slot="footer">
          <span>
            <LoadingText loading={loading}>{rangeStart}-{rangeEnd} von {total}</LoadingText>
          </span>
          <Pagination
            page={page}
            pageCount={pageCount}
            onPageChange={loading ? () => undefined : onPageChange}
          />
        </footer>
      </section>

      <aside className={phoneStyles.sideRail} aria-label="Belegübersicht" data-ui-slot="summary">
        <div className={phoneStyles.summaryItem}>
          <span>Alle</span>
          <strong><LoadingText loading={loading}>{total}</LoadingText></strong>
        </div>
        <div className={phoneStyles.summaryItem}>
          <span>Zu prüfen</span>
          <strong><LoadingText loading={loading}>{pendingCount}</LoadingText></strong>
        </div>
        <div className={phoneStyles.summaryItem}>
          <span>Ohne Zuordnung</span>
          <strong><LoadingText loading={loading}>{unassignedCount}</LoadingText></strong>
        </div>
      </aside>
    </div>
  );
}

/* The least height a table row needs, so a fixed-height table never cuts its last row. */
const TABLE_ROW_MIN_REM = 4;

export default function ReceiptsPage() {
  const mode = usePresentationMode();
  const { userId, orgId } = useAuth();
  const cacheScope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  const initialReceipts = getFinanceCacheState<Awaited<ReturnType<typeof listReceiptsForCurrentOrganization>>>("receipts", cacheScope);
  const [items, setItems] = useState<Receipt[]>(() => initialReceipts.data?.ok ? initialReceipts.data.items.map(mapReceipt) : []);
  const [loading, setLoading] = useState(!initialReceipts.data?.ok);
  const [refreshing, setRefreshing] = useState(Boolean(initialReceipts.data?.ok && !initialReceipts.fresh));
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Alle");
  const [period, setPeriod] = useState("Alle");
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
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
        const month = receipt.date.slice(3, 5);
        return (
          (!needle ||
            `${receipt.file} ${receipt.transaction}`
              .toLowerCase()
              .includes(needle)) &&
          (status === "Alle" || receipt.status === status) &&
          (period === "Alle" ||
            period === "Dieses Jahr" ||
            (period === "Dieser Monat" ? month === "05" : month === "04"))
        );
      }),
    [items, period, query, status],
  );
  const responsivePageSize = useResponsivePageSize({
    defaultSize: 9,
    landscapeSize: 6,
    wideSize: 10,
  });
  const rowsRef = useRef<HTMLDivElement>(null);
  const { rows: pageSize, fitted: rowsFitted } = useFittedRowCount(rowsRef, responsivePageSize, mode, TABLE_ROW_MIN_REM);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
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

  useEffect(() => {
    if (!imagePreviewOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setImagePreviewOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [imagePreviewOpen]);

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
    setModalOpen(true);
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
        setReviewError(result.error.message);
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
    setModalOpen(false);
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

  return (
    <section
      className={
        mode === "phone"
          ? phoneStyles.pageShell
          : mode === "tablet"
            ? `${styles.page} ${styles.tabletPage}`
            : styles.page
      }
      aria-busy={loading}
    >
      <LoadingStatus loading={loading} label="Belege werden geladen…" />
      {refreshing && !loading ? <span className="sr-only" role="status">Belege werden aktualisiert…</span> : null}
      {loadError ? <p className={styles.alert} role="alert">{loadError}</p> : null}
      <header className={styles.pageBanner} data-ui-slot="page-header">
        <div className={styles.bannerCopy}>
          <h1>Belege</h1>
          <p>Belegübersicht</p>
        </div>
        <button
          type="button"
          className={styles.primaryButton}
          onClick={() => setModalOpen(true)}
          disabled={loading}
          data-ui-slot="primary-action"
        >
          <Upload />
          Beleg hinzufügen
        </button>
      </header>
      {mode === "phone" ? (
        <PhoneReceiptsView
          loading={loading}
          receipts={visible}
          query={query}
          onQueryChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
          status={status}
          onStatusChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          period={period}
          onPeriodChange={(value) => {
            setPeriod(value);
            setPage(1);
          }}
          page={currentPage}
          pageCount={pageCount}
          total={filtered.length}
          pendingCount={items.filter((item) => item.status === "Zu prüfen").length}
          unassignedCount={items.filter((item) => item.status === "Ohne Zuordnung").length}
          rangeStart={filtered.length ? (currentPage - 1) * pageSize + 1 : 0}
          rangeEnd={Math.min(currentPage * pageSize, filtered.length)}
          onPageChange={setPage}
          onEdit={openEditReceipt}
          onDelete={openArchiveReceipt}
          onReview={openReviewReceipt}
        />
      ) : (
        <>
          <div className={styles.statusTabs} role="group" aria-label="Belegstatus" data-ui-slot="view-tabs">
            {statusOptions.map((option) => (
              <button
                type="button"
                key={option}
                className={`${styles.statusTab} ${status === option ? styles.statusTabSelected : ""}`}
                aria-pressed={status === option}
                onClick={() => {
                  setStatus(option);
                  setPage(1);
                }}
              >
                {option}
              </button>
            ))}
          </div>

          <div className={styles.contentGrid}>
          <article className={styles.listCard} data-ui-slot="content">
            <div className={styles.filters} data-ui-slot="toolbar">
              <label className={styles.searchField}>
                <Search />
                <span className="sr-only">Belege suchen</span>
                <input
                  value={query}
                  disabled={loading}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Suche nach Dateiname oder Transaktion …"
                />
              </label>
              <Dropdown
                ariaLabel="Zeitraum"
                value={period}
                options={periodOptions}
                onChange={setPeriod}
              />
            </div>
            <div className={`${styles.tableWrap} ui-data-table`} data-ui-slot="list-body">
              <div className={styles.tableHeader}>
                <span>Beleg</span>
                <span>Zugeordnete Transaktion</span>
                <span>Datum</span>
                <span>Betrag</span>
                <span>Status</span>
                <span />
              </div>
              <div
                className={styles.rows}
                ref={rowsRef}
                style={rowsFitted ? ({ "--ui-fixed-table-rows": pageSize, "--ui-receipt-table-rows": pageSize, "--ui-landscape-table-rows": pageSize } as CSSProperties) : undefined}
              >
                {loading ? (
                  <LoadingCollection loading knownItemCount={items.length} emptyHeight="100%" label="Belege werden geladen…"><div /></LoadingCollection>
                ) : !visible.length ? (
                  <EmptyState
                    title="Keine Belege gefunden"
                    description="Ändere die Suche oder setze die Filter zurück."
                    action={<button type="button" className={styles.secondaryButton} onClick={() => { setQuery(""); setStatus("Alle"); setPeriod("Alle"); setPage(1); }}>Filter zurücksetzen</button>}
                  />
                ) : null}
                {!loading && visible.map((receipt) => (
                  <div className={styles.row} key={receipt.id}>
                    <span className={styles.fileCell}>
                      <span className={styles.fileIcon}>
                        <FileText />
                      </span>
                      <span>
                        <strong>{receipt.file}</strong>
                        <small>Hochgeladen von {receipt.uploadedByName}</small>
                      </span>
                    </span>
                    <span data-label="Transaktion" className={styles.transactionCell}>
                      <strong>{receipt.transaction}</strong>
                    </span>
                    <span data-label="Datum" className={`ui-tabular ${styles.muted}`}>
                      {receipt.date}
                    </span>
                    <span data-label="Betrag" className={`ui-tabular ${receipt.amount < 0 ? styles.negative : styles.positive}`}>
                      {formatAmount(receipt.amount)}
                    </span>
                    <span data-label="Status" className={`ui-badge ${styles.statusTag} ${receipt.status === "Geprüft" ? styles.checked : receipt.status === "Zu prüfen" ? styles.review : receipt.status === "Ungültig" ? styles.rejected : styles.unassigned}`}>
                      {receipt.status === "Geprüft" ? <Check /> : receipt.status === "Zu prüfen" ? <Clock3 /> : receipt.status === "Ungültig" ? <X /> : <Link2 />}
                      {receipt.status}
                    </span>
                    <span className={styles.actionCell}>
                      <RowActionMenu
                        label={receipt.file}
                        canEdit={receipt.canEdit}
                        canDelete={receipt.canDelete}
                        onEdit={() => openEditReceipt(receipt)}
                        onDelete={() => openArchiveReceipt(receipt)}
                        onReceipt={() => { void openReviewReceipt(receipt); }}
                        receiptLabel={receipt.status === "Zu prüfen" ? "Beleg prüfen" : "Beleg ansehen"}
                      />
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <footer className={styles.pagination} data-ui-slot="footer">
              <span>
                <LoadingText loading={loading}>{filtered.length
                  ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filtered.length)} von ${filtered.length}`
                  : "0 von 0"}</LoadingText>
              </span>
              <Pagination
                page={currentPage}
                pageCount={pageCount}
                onPageChange={loading ? () => undefined : setPage}
                className={styles.pageButtons}
              />
            </footer>
          </article>

          <aside className={styles.sideRail} aria-label="Belegübersicht" data-ui-slot="summary">
            <div className={styles.summaryGrid}>
            <article className={styles.summaryCard}>
              <span className={styles.summaryIcon}>
                <FileText />
              </span>
              <div>
                <span>Alle Belege</span>
                <strong><LoadingText loading={loading}>{items.length}</LoadingText></strong>
              </div>
            </article>
            <article className={styles.summaryCard}>
              <span className={`${styles.summaryIcon} ${styles.warningIcon}`}>
                <Clock3 />
              </span>
              <div>
                <span>Zu prüfen</span>
                <strong><LoadingText loading={loading}>{items.filter((item) => item.status === "Zu prüfen").length}</LoadingText></strong>
              </div>
            </article>
            <article className={styles.summaryCard}>
              <span className={styles.summaryIcon}>
                <Link2 />
              </span>
              <div>
                <span>Ohne Zuordnung</span>
                <strong><LoadingText loading={loading}>{items.filter((item) => item.status === "Ohne Zuordnung").length}</LoadingText></strong>
              </div>
            </article>
            </div>
          </aside>
          </div>
        </>
      )}

      {modalOpen ? (
        <Dialog
          label={editingReceipt ? "Beleg bearbeiten" : "Beleg hinzufügen"}
          onClose={closeModal}
          overlayClassName={styles.overlay}
          dialogClassName={`${styles.modal} ${mode === "phone" ? phoneStyles.phoneDialog : ""}`}
        >
          <header className={styles.modalHeader}>
            <div>
              <h2>{editingReceipt ? "Beleg bearbeiten" : "Beleg hinzufügen"}</h2>
              <p>{editingReceipt ? "Ändere Dateiname oder Zuordnung. Der Prüfstatus bleibt unverändert." : "Lade einen neuen Beleg hoch und ordne ihn direkt zu."}</p>
            </div>
            <DialogCloseButton
              className={styles.closeButton}
              aria-label="Dialog schließen"
            >
              <X />
            </DialogCloseButton>
          </header>
          <div className={styles.modalBody}>
            {!editingReceipt ? (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".pdf,image/jpeg,image/png"
                  hidden
                  onChange={handleFile}
                />
                {selectedFile ? (
                  <div className={styles.uploadPreview}>
                    {filePreviewUrl ? (
                      <button type="button" className={styles.uploadPreviewButton} onClick={() => setImagePreviewOpen(true)} aria-label={`Vorschau von ${selectedFile.name} öffnen`}>
                        <Image unoptimized width={1200} height={900} src={filePreviewUrl} alt={`Vorschau von ${selectedFile.name}`} className={styles.uploadPreviewImage} />
                      </button>
                    ) : <FileText className={styles.uploadPreviewIcon} aria-hidden="true" />}
                    <div className={styles.uploadPreviewMeta}>
                      <strong>{selectedFile.name}</strong>
                      <span>{selectedFile.type === "application/pdf" ? "PDF-Dokument" : "Bilddatei"}</span>
                    </div>
                    <button type="button" className={styles.removeFileButton} onClick={removeSelectedFile} aria-label="Ausgewählte Datei entfernen"><X aria-hidden="true" /></button>
                  </div>
                ) : (
                  <button type="button" className={styles.uploadArea} onClick={() => fileInput.current?.click()}>
                    <Upload aria-hidden="true" />
                    <strong>Beleg auswählen</strong>
                    <span>PDF, JPG oder PNG bis 5 MB. Auf dem Handy ist auch die Kamera verfügbar.</span>
                    <span className={styles.uploadButton}>Datei wählen</span>
                  </button>
                )}
              </>
            ) : null}
            <label className={styles.formField}>
              <span>Dateiname</span>
              <input
                value={fileName}
                onChange={(event) => setFileName(event.target.value)}
                placeholder="z. B. Rechnung_Mai_2026.pdf"
              />
            </label>
            {transactionsLoading ? (
              <ModalSkeleton />
            ) : (
              <TransactionCombobox
                value={transaction}
                onChange={setTransaction}
                options={availableTransactions}
              />
            )}
          </div>
          {uploadError ? <p className={`${styles.alert} ${styles.modalAlert}`} role="alert">{uploadError}</p> : null}
          <footer className={styles.modalFooter}>
            <DialogCloseButton
              className={styles.secondaryButton}
              disabled={saving}
            >
              Abbrechen
            </DialogCloseButton>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={submitReceipt}
              disabled={saving}
              aria-busy={saving}
            >
              {saving ? (editingReceipt ? "Wird gespeichert …" : "Wird hochgeladen …") : editingReceipt ? "Änderungen speichern" : "Beleg hinzufügen"}
            </button>
          </footer>
        </Dialog>
      ) : null}

      {imagePreviewOpen && filePreviewUrl && selectedFile ? (
        <div
          className={styles.imageLightbox}
          role="dialog"
          aria-modal="true"
          aria-label={`Vollansicht von ${selectedFile.name}`}
          tabIndex={-1}
          onClick={() => setImagePreviewOpen(false)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setImagePreviewOpen(false);
          }}
        >
          <button
            type="button"
            className={styles.imageLightboxClose}
            onClick={() => setImagePreviewOpen(false)}
            aria-label="Vorschau schließen"
          >
            <X aria-hidden="true" />
          </button>
          <Image
            unoptimized
            width={1600}
            height={1200}
            src={filePreviewUrl}
            alt={`Vollansicht von ${selectedFile.name}`}
            className={styles.imageLightboxImage}
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      ) : null}

      {archiveTarget ? (
        <Dialog
          label="Beleg archivieren"
          onClose={() => { if (!saving) setArchiveTarget(null); }}
          overlayClassName={styles.overlay}
          dialogClassName={`${styles.modal} ${mode === "phone" ? phoneStyles.phoneDialog : ""}`}
        >
          <header className={styles.modalHeader}>
            <div>
              <h2>Beleg archivieren?</h2>
              <p>Die Datei bleibt für die Nachvollziehbarkeit erhalten und wird aus der aktiven Liste entfernt.</p>
            </div>
            <DialogCloseButton
              className={styles.closeButton}
              disabled={saving}
              aria-label="Dialog schließen"
            >
              <X />
            </DialogCloseButton>
          </header>
          <div className={styles.modalBody}>
            <label className={styles.formField}>
              <span>Grund</span>
              <input
                value={archiveReason}
                onChange={(event) => setArchiveReason(event.target.value)}
                placeholder="Warum soll der Beleg archiviert werden?"
              />
            </label>
            {actionError ? (
              <p
                className={`${styles.alert} ${styles.modalAlert}`}
                role="alert"
              >
                {actionError}
              </p>
            ) : null}
          </div>
          <footer className={styles.modalFooter}>
            <DialogCloseButton
              className={styles.secondaryButton}
              disabled={saving}
            >
              Abbrechen
            </DialogCloseButton>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={confirmArchiveReceipt}
              disabled={saving || !archiveReason.trim()}
              aria-busy={saving}
            >
              {saving ? "Wird archiviert …" : "Archivieren"}
            </button>
          </footer>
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
    </section>
  );
}
