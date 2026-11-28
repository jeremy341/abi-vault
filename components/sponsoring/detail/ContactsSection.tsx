"use client";

import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Alert, Badge, Button, EmptyState, Field, FormError, List, Row, Section, SkeletonRows } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import {
  deleteContact,
  listContacts,
  saveContact,
  setPrimaryContact,
  type SponsorContact,
} from "@/features/sponsoring/actions/contacts";
import type { SponsorCompany } from "@/features/sponsoring/actions/sponsoring";

type ContactDraft = {
  id?: string;
  name: string;
  role: string;
  email: string;
  phone: string;
};

const EMPTY_DRAFT: ContactDraft = { name: "", role: "", email: "", phone: "" };

function messageFor(code: string | undefined) {
  if (code === "FORBIDDEN") return "Dafür fehlt dir die Berechtigung.";
  if (code === "COMPANY_NOT_FOUND") return "Die Firma gehört nicht zu dieser Klasse oder ist nicht mehr verfügbar.";
  if (code === "CONTACT_NOT_FOUND") return "Die Kontaktperson ist nicht mehr verfügbar. Lade die Liste neu.";
  if (code === "INVALID_CONTACT") return "Bitte prüfe Name und E-Mail-Adresse.";
  return "Die Kontaktpersonen konnten nicht geändert werden.";
}

function phoneLink(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function ContactsSection({ company, onChanged }: { company: SponsorCompany; onChanged: () => void }) {
  const { can } = useAccess();
  const canEdit = can("sponsoring:edit");
  const [loadState, setLoadState] = useState<{ key: string; contacts: SponsorContact[]; error: string }>({ key: "", contacts: [], error: "" });
  const [actionError, setActionError] = useState("");
  const [draft, setDraft] = useState<ContactDraft | null>(null);
  const [formError, setFormError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  const requestKey = `${company.id}:${reloadVersion}`;
  const loading = loadState.key !== requestKey;
  const contacts = loading ? [] : loadState.contacts;
  const loadError = loading ? "" : loadState.error;

  useEffect(() => {
    let active = true;
    listContacts(company.id)
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setLoadState({
            key: requestKey,
            contacts: [],
            error: result.error === "FORBIDDEN" ? "Dafür fehlt dir die Berechtigung." : "Kontaktpersonen konnten nicht geladen werden.",
          });
          return;
        }
        setLoadState({ key: requestKey, contacts: result.contacts, error: "" });
      })
      .catch(() => {
        if (active) setLoadState({ key: requestKey, contacts: [], error: "Kontaktpersonen konnten nicht geladen werden." });
      });
    return () => { active = false; };
  }, [company.id, reloadVersion, requestKey]);

  function openNew() {
    setFormError("");
    setActionError("");
    setDraft({ ...EMPTY_DRAFT });
    setConfirmDeleteId(null);
  }

  function openEdit(contact: SponsorContact) {
    setFormError("");
    setActionError("");
    setDraft({ id: contact.id, name: contact.name, role: contact.role, email: contact.email, phone: contact.phone });
    setConfirmDeleteId(null);
  }

  function finishChange() {
    setDraft(null);
    setFormError("");
    setActionError("");
    setConfirmDeleteId(null);
    setReloadVersion((value) => value + 1);
    onChanged();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    if (!draft.name.trim()) {
      setFormError("Gib den Namen der Kontaktperson ein.");
      return;
    }
    if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
      setFormError("Gib eine gültige E-Mail-Adresse ein.");
      return;
    }

    setBusy(true);
    setFormError("");
    const result = await saveContact({ companyId: company.id, ...draft }).catch(() => null);
    setBusy(false);
    if (!result?.ok) {
      setFormError(messageFor(result?.error));
      return;
    }
    finishChange();
  }

  async function makePrimary(contact: SponsorContact) {
    if (busy) return;
    setBusy(true);
    setActionError("");
    const result = await setPrimaryContact(company.id, contact.id).catch(() => null);
    setBusy(false);
    if (!result?.ok) {
      setActionError(messageFor(result?.error));
      return;
    }
    finishChange();
  }

  async function remove(contact: SponsorContact) {
    if (busy) return;
    setBusy(true);
    setActionError("");
    const result = await deleteContact(contact.id).catch(() => null);
    setBusy(false);
    if (!result?.ok) {
      setActionError(messageFor(result?.error));
      return;
    }
    finishChange();
  }

  return (
    <Section
      title="Kontaktpersonen"
      className="sponsor-contacts"
      actions={canEdit ? (
        <Button size="sm" onClick={openNew} disabled={busy}>
          <Plus aria-hidden="true" /> Kontakt hinzufügen
        </Button>
      ) : undefined}
    >
      {actionError ? <Alert tone="danger">{actionError}</Alert> : null}

      {loading ? (
        <SkeletonRows rows={2} label="Kontaktpersonen werden geladen …" />
      ) : loadError ? (
        <Alert
          tone="danger"
          action={<Button size="sm" onClick={() => setReloadVersion((value) => value + 1)}>Erneut laden</Button>}
        >
          {loadError}
        </Alert>
      ) : (
        <>
          {contacts.length ? (
            <List className="sponsor-contacts-list">
              {contacts.map((contact) => (
                <div className="sponsor-contact-entry" key={contact.id}>
                  <Row
                    className="sponsor-contact-row"
                    title={contact.name}
                    subtitle={(
                      <span className="sponsor-contact-details">
                        {contact.role ? <span>{contact.role}</span> : null}
                        {contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : null}
                        {contact.phone ? <a href={phoneLink(contact.phone)}>{contact.phone}</a> : null}
                      </span>
                    )}
                    trailing={contact.isPrimary ? <Badge tone="success">Hauptkontakt</Badge> : undefined}
                    actions={canEdit ? (
                      <span className="sponsor-contact-actions">
                        {!contact.isPrimary ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            iconOnly
                            disabled={busy}
                            onClick={() => { void makePrimary(contact); }}
                            aria-label={`${contact.name} als Hauptkontakt festlegen`}
                            title="Als Hauptkontakt festlegen"
                          >
                            <Star aria-hidden="true" />
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          disabled={busy}
                          onClick={() => openEdit(contact)}
                          aria-label={`${contact.name} bearbeiten`}
                          title="Kontaktperson bearbeiten"
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          disabled={busy}
                          onClick={() => { setActionError(""); setConfirmDeleteId(contact.id); setDraft(null); }}
                          aria-label={`${contact.name} löschen`}
                          title="Kontaktperson löschen"
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </span>
                    ) : undefined}
                  />
                  {confirmDeleteId === contact.id ? (
                    <div className="sponsor-contact-confirm" role="group" aria-label={`${contact.name} löschen`}>
                      <span role="status" aria-live="polite">Kontaktperson wirklich löschen?</span>
                      <span className="sponsor-contact-confirm-actions">
                        <Button size="sm" variant="danger" disabled={busy} onClick={() => { void remove(contact); }}>Löschen</Button>
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmDeleteId(null)}>Abbrechen</Button>
                      </span>
                    </div>
                  ) : null}
                </div>
              ))}
            </List>
          ) : !draft ? (
            <EmptyState size="sm" title="Noch keine Kontaktperson" description="Lege eine Person für diese Firma an." />
          ) : null}

          {draft ? (
            <form className="sponsor-contact-form" onSubmit={(event) => { void submit(event); }} noValidate>
              <h3 className="sponsor-contact-form-title">{draft.id ? "Kontaktperson bearbeiten" : "Kontaktperson hinzufügen"}</h3>
              <div className="sponsor-contact-fields">
                <Field label="Name">
                  <input
                    className="ui-input"
                    autoComplete="name"
                    maxLength={120}
                    required
                    value={draft.name}
                    aria-invalid={Boolean(formError && !draft.name.trim()) || undefined}
                    onChange={(event) => { setDraft({ ...draft, name: event.target.value }); setFormError(""); }}
                  />
                </Field>
                <Field label="Funktion">
                  <input
                    className="ui-input"
                    autoComplete="organization-title"
                    maxLength={120}
                    value={draft.role}
                    onChange={(event) => setDraft({ ...draft, role: event.target.value })}
                  />
                </Field>
                <Field label="E-Mail">
                  <input
                    className="ui-input"
                    type="email"
                    autoComplete="email"
                    maxLength={200}
                    value={draft.email}
                    aria-invalid={Boolean(formError && draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) || undefined}
                    onChange={(event) => { setDraft({ ...draft, email: event.target.value }); setFormError(""); }}
                  />
                </Field>
                <Field label="Telefon">
                  <input
                    className="ui-input"
                    type="tel"
                    autoComplete="tel"
                    maxLength={60}
                    value={draft.phone}
                    onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
                  />
                </Field>
              </div>
              <FormError message={formError} />
              <div className="sponsor-contact-form-actions">
                <Button type="button" variant="ghost" disabled={busy} onClick={() => { setDraft(null); setFormError(""); }}>Abbrechen</Button>
                <Button type="submit" variant="primary" disabled={busy} aria-busy={busy}>
                  {busy ? "Wird gespeichert …" : "Speichern"}
                </Button>
              </div>
            </form>
          ) : null}
        </>
      )}
    </Section>
  );
}
