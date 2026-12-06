"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Card, EmptyState, List, Page, Row, SkeletonRows, Tabs, ModalBody, ModalCancel, ModalFooter, ModalHeader } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { Dialog } from "@/components/ui/dialog";
import { createExampleTemplates, deleteTemplate, getTemplateContext, listSponsorTemplates, type SponsorTemplate } from "@/features/sponsoring/actions/templates";
import { type SponsorTemplateKind } from "@/features/sponsoring/schemas/templates";
import { fillTemplate } from "@/features/sponsoring/templates/fill";
import { TemplateEditorDialog } from "./TemplateEditorDialog";
import { UseTemplateDialog } from "./UseTemplateDialog";
import { useSponsoring } from "../shared";
import { useSponsorDialogs } from "../useDialogs";
import type { SponsoringData } from "@/features/sponsoring/types";
import { TEMPLATE_SAMPLE_VALUES } from "./sample";

type Filter = "all" | SponsorTemplateKind;

const ERRORS: Record<string, string> = {
  FORBIDDEN: "Dafür fehlt dir die Berechtigung.",
  INVALID_TEMPLATE: "Diese Vorlage ist ungültig.",
};

const kindLabel = (kind: SponsorTemplateKind) => kind === "email" ? "E-Mail" : "Brief";

function firstLine(text: string) {
  return text.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? "Noch kein Text";
}

export function TemplatesManager({
  initialData,
  initialTemplates,
  initialSenderName,
  initialLoadError,
}: {
  initialData: SponsoringData | null;
  initialTemplates: SponsorTemplate[] | null;
  initialSenderName: string;
  initialLoadError: string;
}) {
  const { can } = useAccess();
  const mayEdit = can("sponsoring:edit");
  const { data, reload: reloadCompanies } = useSponsoring(initialData ?? undefined);
  const { openNew, openLog, dialogs } = useSponsorDialogs(data, () => { void reloadCompanies(); });
  const [using, setUsing] = useState<SponsorTemplate | null>(null);
  const [templates, setTemplates] = useState<SponsorTemplate[] | null>(initialTemplates);
  const [senderName, setSenderName] = useState(initialSenderName);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(initialLoadError);
  const [actionError, setActionError] = useState("");
  const [round, setRound] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTemplate, setEditorTemplate] = useState<SponsorTemplate | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SponsorTemplate | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (round === 0) return;
    let active = true;
    Promise.all([
      listSponsorTemplates().catch(() => null),
      getTemplateContext().catch(() => null),
    ]).then(([result, context]) => {
      if (!active) return;
      if (!result?.ok) {
        setTemplates(null);
        setLoadError("Die Vorlagen konnten nicht geladen werden.");
      } else {
        setTemplates(result.templates);
        setLoadError("");
      }
      if (context?.ok) setSenderName(context.displayName);
    }).catch(() => {
      if (!active) return;
      setTemplates(null);
      setLoadError("Die Vorlagen konnten nicht geladen werden.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [round]);

  const counts = useMemo(() => ({
    all: templates?.length ?? 0,
    email: templates?.filter((item) => item.kind === "email").length ?? 0,
    letter: templates?.filter((item) => item.kind === "letter").length ?? 0,
  }), [templates]);

  const visible = useMemo(() => (templates ?? []).filter((template) => filter === "all" || template.kind === filter), [templates, filter]);

  function reload() {
    setLoading(true);
    setRound((value) => value + 1);
  }

  async function createExamples() {
    if (busy) return;
    setBusy(true);
    setActionError("");
    const result = await createExampleTemplates().catch(() => null);
    setBusy(false);
    if (!result?.ok) {
      setActionError(ERRORS[result?.error ?? ""] ?? "Die Beispielvorlagen konnten nicht angelegt werden.");
      return;
    }
    reload();
  }

  async function removeTemplate() {
    if (!pendingDelete || busy) return;
    setBusy(true);
    setActionError("");
    const result = await deleteTemplate(pendingDelete.id).catch(() => null);
    setBusy(false);
    if (!result?.ok) {
      setActionError(ERRORS[result?.error ?? ""] ?? "Die Vorlage konnte nicht gelöscht werden.");
      return;
    }
    setPendingDelete(null);
    reload();
  }

  function openEditor(template: SponsorTemplate | null) {
    setActionError("");
    setEditorTemplate(template);
    setEditorOpen(true);
  }

  return (
    <Page
      title="Angebote"
      eyebrow="Sponsoring"
      description="Fertige Texte für Anfrage, Nachfassen und Danke. Du füllst sie mit einer Firma aus und kopierst sie oder öffnest dein E-Mail-Programm. Abi Vault verschickt nichts selbst."
      aria-busy={loading}
      actions={mayEdit && templates?.length ? <Button variant="primary" onClick={() => openEditor(null)}><Plus aria-hidden="true" /> Vorlage erstellen</Button> : undefined}
      className="sponsor-templates-page"
    >
      {loadError ? <Alert tone="danger" action={<Button size="sm" onClick={reload}>Erneut laden</Button>}>{loadError}</Alert> : null}
      {actionError ? <Alert tone="danger">{actionError}</Alert> : null}

      {loading && !templates ? (
        <Card flush><SkeletonRows rows={4} label="Vorlagen werden geladen …" /></Card>
      ) : loadError ? null : templates && templates.length === 0 ? (
        <Card>
          <EmptyState
            title="Noch keine Vorlagen"
            description={mayEdit ? "Vorlagen setzen Firma, Ansprechperson und Betrag selbst ein. Starte mit Beispielen oder schreibe eine eigene." : "Für dieses Sponsoring-Team sind noch keine Vorlagen hinterlegt."}
            action={mayEdit ? (
              <>
                <Button variant="primary" onClick={createExamples} disabled={busy} aria-busy={busy}>{busy ? "Vorlagen werden angelegt …" : "Beispielvorlagen anlegen"}</Button>
                <Button onClick={() => openEditor(null)}>Eigene Vorlage schreiben</Button>
              </>
            ) : undefined}
          />
        </Card>
      ) : templates ? (
        <>
          <div className="ui-toolbar">
            <Tabs
              label="Vorlagen filtern"
              value={filter}
              onChange={setFilter}
              items={[
                { value: "all", label: "Alle", count: counts.all },
                { value: "email", label: "E-Mail", count: counts.email },
                { value: "letter", label: "Brief", count: counts.letter },
              ]}
            />
          </div>
          {visible.length ? (
            <Card flush clip>
              <List>
                {visible.map((template) => {
                  const preview = fillTemplate(firstLine(template.body), { ...TEMPLATE_SAMPLE_VALUES, absender: senderName });
                  return (
                    <Row
                      key={template.id}
                      className="sponsor-template-row"
                      leading={<Badge>{kindLabel(template.kind)}</Badge>}
                      title={template.name}
                      subtitle={preview}
                      aria-label={mayEdit ? `Vorlage ${template.name} bearbeiten` : `Vorlage ${template.name}`}
                      onClick={mayEdit ? () => openEditor(template) : undefined}
                      actions={mayEdit ? (
                        <>
                          <Button size="sm" aria-label={`Vorlage ${template.name} für eine Firma verwenden`} onClick={() => setUsing(template)}>Verwenden</Button>
                          {template.canDelete ? (
                            <Button variant="ghost" size="sm" iconOnly aria-label={`Vorlage ${template.name} löschen`} onClick={() => setPendingDelete(template)}>
                              <Trash2 aria-hidden="true" />
                            </Button>
                          ) : null}
                        </>
                      ) : undefined}
                    />
                  );
                })}
              </List>
            </Card>
          ) : (
            <Card><EmptyState size="sm" title="Keine Vorlagen in dieser Kategorie" description="Wähle einen anderen Filter aus." /></Card>
          )}
        </>
      ) : null}

      {using && templates ? (
        <UseTemplateDialog
          template={using}
          templates={templates}
          companies={data?.companies ?? []}
          senderName={senderName}
          onClose={() => setUsing(null)}
          onLog={(companyId, preset) => { setUsing(null); openLog(companyId, preset); }}
          onNewCompany={() => { setUsing(null); openNew(); }}
        />
      ) : null}

      {editorOpen ? (
        <TemplateEditorDialog
          key={editorTemplate?.id ?? "new"}
          template={editorTemplate}
          senderName={senderName}
          onClose={() => setEditorOpen(false)}
          onSaved={() => { setEditorOpen(false); reload(); }}
        />
      ) : null}

      {pendingDelete ? (
        <Dialog label="Vorlage löschen" size="sm" dialogClassName="sponsor-dialog" onClose={() => { if (!busy) setPendingDelete(null); }}>
          <ModalHeader title="Vorlage löschen" closeDisabled={busy} />
          <ModalBody>
            <p>Möchtest du „{pendingDelete.name}“ wirklich löschen?</p>
            {actionError ? <Alert tone="danger">{actionError}</Alert> : null}
          </ModalBody>
          <ModalFooter>
            <ModalCancel disabled={busy} />
            <Button variant="danger" onClick={removeTemplate} disabled={busy} aria-busy={busy}>{busy ? "Wird gelöscht …" : "Vorlage löschen"}</Button>
          </ModalFooter>
        </Dialog>
      ) : null}
      {dialogs}
    </Page>
  );
}
