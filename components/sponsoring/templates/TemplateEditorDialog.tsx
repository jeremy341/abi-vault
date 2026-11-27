"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader, Select } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { saveTemplate, type SponsorTemplate } from "@/features/sponsoring/actions/templates";
import { type SponsorTemplateKind } from "@/features/sponsoring/schemas/templates";
import { fillTemplate } from "@/features/sponsoring/templates/fill";
import { TEMPLATE_SAMPLE_VALUES } from "./sample";

const PLACEHOLDERS = [
  { token: "{{firma}}", description: "Name der Firma" },
  { token: "{{ansprechperson}}", description: "Name der Ansprechperson" },
  { token: "{{anrede}}", description: "Passende neutrale Anrede" },
  { token: "{{paket}}", description: "Name des Pakets" },
  { token: "{{betrag}}", description: "Zusage, sonst Anfrage" },
  { token: "{{absender}}", description: "Dein Anzeigename" },
] as const;

const ERRORS: Record<string, string> = {
  FORBIDDEN: "Dafür fehlt dir die Berechtigung.",
  INVALID_TEMPLATE: "Bitte prüfe Name, Betreff und Text der Vorlage.",
  NOT_FOUND: "Diese Vorlage gibt es nicht mehr.",
};

export function TemplateEditorDialog({ template, senderName, onClose, onSaved }: {
  template: SponsorTemplate | null;
  senderName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(template?.name ?? "");
  const [kind, setKind] = useState<SponsorTemplateKind>(template?.kind ?? "email");
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const bodyInput = useRef<HTMLTextAreaElement>(null);

  function insertPlaceholder(placeholder: string) {
    const input = bodyInput.current;
    const start = input?.selectionStart ?? body.length;
    const end = input?.selectionEnd ?? body.length;
    const nextBody = `${body.slice(0, start)}${placeholder}${body.slice(end)}`;
    setBody(nextBody);
    window.requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + placeholder.length, start + placeholder.length);
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    const input = kind === "email"
      ? { id: template?.id, name, kind, subject, body }
      : { id: template?.id, name, kind, subject: "" as const, body };
    const result = await saveTemplate(input).catch(() => null);
    setSaving(false);
    if (!result?.ok) {
      setError(ERRORS[result?.error ?? ""] ?? "Die Vorlage konnte nicht gespeichert werden.");
      return;
    }
    onSaved();
  }

  const previewValues = { ...TEMPLATE_SAMPLE_VALUES, absender: senderName };
  const previewSubject = fillTemplate(subject, previewValues);
  const previewBody = fillTemplate(body, previewValues);

  return (
    <Dialog label={template ? "Vorlage bearbeiten" : "Vorlage erstellen"} size="xl" dialogClassName="sponsor-template-dialog" onClose={onClose}>
      <ModalHeader title={template ? "Vorlage bearbeiten" : "Neue Vorlage"} closeDisabled={saving} />
      <form onSubmit={save} noValidate>
        <ModalBody className="sponsor-template-modal-body">
          <div className="sponsor-template-editor-grid">
            <div className="ui-form">
              <Field label="Name">
                <input className="ui-input" maxLength={80} required value={name} onChange={(event) => { setName(event.target.value); setError(""); }} />
              </Field>
              <Field label="Art">
                <Select
                  aria-label="Art der Vorlage"
                  value={kind}
                  onChange={(value) => { setKind(value); if (value === "letter") setSubject(""); setError(""); }}
                  options={[{ value: "email", label: "E-Mail" }, { value: "letter", label: "Brief" }]}
                />
              </Field>
              {kind === "email" ? (
                <Field label="Betreff">
                  <input className="ui-input" maxLength={200} required value={subject} onChange={(event) => { setSubject(event.target.value); setError(""); }} />
                </Field>
              ) : null}
              <Field label="Text">
                <textarea
                  ref={bodyInput}
                  className="ui-input sponsor-template-body-input"
                  rows={10}
                  maxLength={8000}
                  required
                  placeholder="Schreibe hier den Text deiner Vorlage."
                  value={body}
                  onChange={(event) => { setBody(event.target.value); setError(""); }}
                />
              </Field>
              <section className="sponsor-template-help" aria-labelledby="sponsor-template-help-title">
                <h3 id="sponsor-template-help-title" className="ui-subhead">Platzhalter einfügen</h3>
                <div className="sponsor-template-placeholder-buttons">
                  {PLACEHOLDERS.map(({ token }) => (
                    <Button key={token} type="button" size="sm" variant="secondary" onClick={() => insertPlaceholder(token)} aria-label={`Platzhalter ${token} einfügen`}>
                      <code>{token}</code>
                    </Button>
                  ))}
                </div>
                <ul className="sponsor-template-placeholder-help">
                  {PLACEHOLDERS.map(({ token, description }) => (
                    <li key={token}><code>{token}</code><span>{description}</span></li>
                  ))}
                </ul>
              </section>
            </div>

            <section className="sponsor-template-preview" aria-labelledby="sponsor-template-preview-title">
              <h3 id="sponsor-template-preview-title" className="ui-subhead">Vorschau mit Beispieldaten</h3>
              {kind === "email" ? (
                <div className="sponsor-template-preview-subject">
                  <span className="ui-muted">Betreff</span>
                  <p>{previewSubject || "Noch kein Betreff"}</p>
                </div>
              ) : null}
              <pre className="sponsor-template-preview-text">{previewBody || "Dein Text erscheint hier."}</pre>
            </section>
          </div>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
            {saving ? "Wird gespeichert …" : template ? "Änderungen speichern" : "Vorlage anlegen"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}
