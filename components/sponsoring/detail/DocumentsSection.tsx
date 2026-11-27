"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FileText } from "lucide-react";
import { Alert, Badge, Button, EmptyState, Field, FormError, List, Row, Section, Select, SkeletonRows, Tile } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import {
  deleteDocument,
  getDocumentUrl,
  listDocuments,
  uploadDocument,
  type SponsorDocument,
} from "@/features/sponsoring/actions/documents";
import {
  MAX_SPONSOR_DOCUMENT_SIZE_BYTES,
  SPONSOR_DOCUMENT_KINDS,
  SPONSOR_DOCUMENT_KIND_LABELS,
  type SponsorDocumentKind,
} from "@/features/sponsoring/schemas/documents";
import type { SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { formatGermanDate } from "@/lib/ui/calendar";

const KIND_OPTIONS = SPONSOR_DOCUMENT_KINDS.map((value) => ({
  value,
  label: SPONSOR_DOCUMENT_KIND_LABELS[value],
}));

const ERROR_MESSAGES: Record<string, string> = {
  FORBIDDEN: "Dafür fehlt dir die Berechtigung.",
  INVALID_FILE: "Wähle zuerst eine Datei aus.",
  INVALID_DOCUMENT: "Die Dokumentangaben sind ungültig. Bitte prüfe die Auswahl.",
  TOO_LARGE: "Die Datei darf höchstens 10 MB groß sein.",
  WRONG_TYPE: "Erlaubt sind PDF-, JPEG- und PNG-Dateien mit passendem Dateinamen.",
  NOT_FOUND: "Die Firma oder das Dokument wurde nicht gefunden.",
  UPLOAD_FAILED: "Der Upload ist fehlgeschlagen. Bitte versuche es erneut.",
  UPLOAD_CLEANUP_FAILED: "Der Upload wurde nicht gespeichert und konnte nicht automatisch aufgeräumt werden. Bitte informiere die Projektleitung.",
  SAVE_FAILED: "Der Upload konnte nicht abgeschlossen werden. Bitte versuche es erneut.",
  STORAGE_DELETE_FAILED: "Der Dokumenteintrag bleibt bestehen, weil die Datei nicht aus dem Speicher entfernt werden konnte.",
  DELETE_FAILED: "Die Datei wurde entfernt, aber der Dokumenteintrag konnte nicht gelöscht werden. Bitte lade die Liste neu.",
  FAILED: "Die Dokumente konnten nicht geladen oder verarbeitet werden.",
};

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} Byte`;
  const format = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
  if (bytes < 1024 * 1024) return `${format.format(bytes / 1024)} KB`;
  return `${format.format(bytes / (1024 * 1024))} MB`;
}

function formatCreatedDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "–";
  const parts = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return formatGermanDate(`${part("year")}-${part("month")}-${part("day")}`) || "–";
}

/** Private files and their metadata for one company. */
export function DocumentsSection({ company, onChanged }: { company: SponsorCompany; onChanged: () => void }) {
  const { can } = useAccess();
  const [documents, setDocuments] = useState<SponsorDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [kind, setKind] = useState<SponsorDocumentKind>("other");
  const [busy, setBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const canEdit = can("sponsoring:edit");

  function refreshDocuments() {
    setLoading(true);
    setLoadError("");
    setDocuments([]);
    setRefresh((value) => value + 1);
  }

  useEffect(() => {
    let active = true;
    listDocuments(company.id)
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setLoadError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.FAILED);
          return;
        }
        setDocuments(result.documents);
      })
      .catch(() => {
        if (active) setLoadError(ERROR_MESSAGES.FAILED);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [company.id, refresh]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const file = fileInput.current?.files?.[0];
    setActionError("");
    setMessage("");
    if (!file) {
      setActionError(ERROR_MESSAGES.INVALID_FILE);
      return;
    }
    if (file.size > MAX_SPONSOR_DOCUMENT_SIZE_BYTES) {
      setActionError(ERROR_MESSAGES.TOO_LARGE);
      return;
    }

    const formData = new FormData(form);
    formData.set("companyId", company.id);
    formData.set("kind", kind);
    setBusy(true);
    const result = await uploadDocument(formData).catch(() => null);
    setBusy(false);
    if (!result?.ok) {
      setActionError(ERROR_MESSAGES[result?.error ?? ""] ?? ERROR_MESSAGES.UPLOAD_FAILED);
      return;
    }

    form.reset();
    setKind("other");
    setMessage("Dokument hochgeladen.");
    refreshDocuments();
    onChanged();
  }

  async function download(document: SponsorDocument) {
    if (downloadingId) return;
    setActionError("");
    setDownloadingId(document.id);
    const result = await getDocumentUrl(document.id).catch(() => null);
    setDownloadingId(null);
    if (!result?.ok) {
      setActionError(ERROR_MESSAGES[result?.error ?? ""] ?? "Der Download-Link konnte nicht erstellt werden.");
      return;
    }
    window.open(result.url, "_blank", "noopener,noreferrer");
  }

  async function remove(document: SponsorDocument) {
    if (busy) return;
    setBusy(true);
    setActionError("");
    setMessage("");
    const result = await deleteDocument(document.id).catch(() => null);
    setBusy(false);
    setConfirmingId(null);
    if (!result?.ok) {
      setActionError(ERROR_MESSAGES[result?.error ?? ""] ?? "Das Dokument konnte nicht gelöscht werden.");
      return;
    }
    setMessage("Dokument gelöscht.");
    refreshDocuments();
    onChanged();
  }

  return (
    <Section title="Dokumente" count={documents.length} className="sponsor-documents">
      {canEdit ? (
        <form className="sponsor-documents-form" onSubmit={upload}>
          <Field label="Art des Dokuments">
            <Select
              value={kind}
              onChange={setKind}
              options={KIND_OPTIONS}
              disabled={busy}
              aria-label="Art des Dokuments"
            />
          </Field>
          <Field label="Datei" hint="PDF, JPEG oder PNG · höchstens 10 MB.">
            <input
              ref={fileInput}
              id="sponsor-document-file"
              className="ui-input"
              type="file"
              name="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              aria-label="Dokumentdatei"
              aria-invalid={actionError ? true : undefined}
              disabled={busy}
              required
            />
          </Field>
          <div className="sponsor-documents-upload-action">
            <Button type="submit" variant="primary" disabled={busy} aria-busy={busy}>
              {busy ? "Wird hochgeladen …" : "Hochladen"}
            </Button>
            {busy ? <span role="status" aria-live="polite">Datei wird geprüft und gespeichert …</span> : null}
          </div>
        </form>
      ) : null}

      <FormError message={actionError} />
      {message ? <Alert tone="success">{message}</Alert> : null}
      {loadError ? (
        <Alert
          tone="danger"
          action={<Button type="button" onClick={refreshDocuments}>Erneut versuchen</Button>}
        >
          {loadError}
        </Alert>
      ) : null}
      {loading ? <SkeletonRows rows={2} label="Dokumente werden geladen …" /> : null}
      {!loading && !loadError && documents.length === 0 ? <EmptyState title="Noch keine Dokumente" size="sm" /> : null}
      {!loading && documents.length > 0 ? (
        <List className="sponsor-documents-list" aria-label="Dokumente dieser Firma">
          {documents.map((document) => (
            <Row
              key={document.id}
              className="sponsor-documents-row"
              leading={<Tile><FileText aria-hidden="true" /></Tile>}
              title={(
                <span className="sponsor-documents-name">
                  <span className="sponsor-documents-file-name" title={document.fileName}>{document.fileName}</span>
                  <Badge>{SPONSOR_DOCUMENT_KIND_LABELS[document.kind]}</Badge>
                </span>
              )}
              subtitle={`${formatFileSize(document.fileSizeBytes)} · ${formatCreatedDate(document.createdAt)} · ${document.uploadedByName}`}
              actions={(
                <>
                  <Button
                    type="button"
                    onClick={() => download(document)}
                    disabled={downloadingId !== null || busy}
                    aria-busy={downloadingId === document.id}
                  >
                    {downloadingId === document.id ? "Wird geöffnet …" : "Herunterladen"}
                  </Button>
                  {canEdit && document.canDelete ? (
                    confirmingId === document.id ? (
                      <>
                        <span role="status" aria-live="polite">Dokument wirklich löschen?</span>
                        <Button type="button" variant="danger" onClick={() => remove(document)} disabled={busy}>
                          Endgültig löschen
                        </Button>
                        <Button type="button" variant="ghost" onClick={() => setConfirmingId(null)} disabled={busy}>
                          Abbrechen
                        </Button>
                      </>
                    ) : (
                      <Button type="button" variant="ghost" onClick={() => setConfirmingId(document.id)} disabled={busy}>
                        Löschen
                      </Button>
                    )
                  ) : null}
                </>
              )}
            />
          ))}
        </List>
      ) : null}
    </Section>
  );
}
