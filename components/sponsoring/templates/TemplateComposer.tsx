"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Button, Field, Select } from "@/components/kit";
import { listContacts, type SponsorContact } from "@/features/sponsoring/actions/contacts";
import type { SponsorTemplate } from "@/features/sponsoring/actions/templates";
import { buildMailto, fillTemplate, missingPlaceholders } from "@/features/sponsoring/templates/fill";
import type { MessagePurpose } from "@/features/sponsoring/thanks";
import type { SponsorCompany } from "@/features/sponsoring/types";
import { berlinDay } from "@/features/sponsoring/berlin";
import { FOLLOW_UPS, followUpDay, type ActivityPreset } from "../follow-up";

/* Longer mail links are cut off or ignored by some mail programs. */
const MAX_MAILTO_LENGTH = 1800;

/**
 * One template filled in for one company. The text can still be changed, then copied or handed
 * to the person's mail program. Nothing is sent or stored from here.
 */
export function TemplateComposer({ company, templates, senderName, initialTemplateId, purpose, onLog }: {
  company: SponsorCompany;
  templates: SponsorTemplate[];
  senderName: string;
  initialTemplateId?: string;
  /** "thanks" writes a thank-you entry and plans no follow-up; the default plans one for next week. */
  purpose?: MessagePurpose;
  /** Opens the contact dialog, ready to write down that this went out. */
  onLog: (preset: ActivityPreset) => void;
}) {
  const [templateId, setTemplateId] = useState(initialTemplateId ?? templates[0]?.id ?? "");
  const [contacts, setContacts] = useState<{ companyId: string; items: SponsorContact[] }>({ companyId: "", items: [] });
  const [contactId, setContactId] = useState("");

  useEffect(() => {
    let active = true;
    listContacts(company.id)
      .then((result) => { if (active && result.ok) setContacts({ companyId: company.id, items: result.contacts }); })
      .catch(() => {});
    return () => { active = false; };
  }, [company.id]);

  const people = contacts.companyId === company.id ? contacts.items : [];
  const person = people.find((item) => item.id === contactId) ?? people.find((item) => item.isPrimary) ?? people[0] ?? null;
  const template = templates.find((item) => item.id === templateId) ?? templates[0];
  if (!template) return null;

  const values = {
    firma: company.name,
    ansprechperson: person ? person.name : company.contactName,
    paket: company.packageName,
    pledgedMinor: company.pledgedMinor,
    askedMinor: company.askedMinor,
    absender: senderName,
  };

  return (
    <div className="ui-form">
      <div className="ui-field-grid">
        <Field label="Vorlage">
          <Select value={template.id} onChange={setTemplateId} options={templates.map((item) => ({ value: item.id, label: `${item.name} · ${item.kind === "email" ? "E-Mail" : "Brief"}` }))} />
        </Field>
        {people.length > 1 && person ? (
          <Field label="Ansprechperson">
            <Select value={person.id} onChange={setContactId} options={people.map((item) => ({ value: item.id, label: item.name }))} />
          </Field>
        ) : null}
      </div>
      <FilledText
        key={`${template.id}:${person?.id ?? "none"}`}
        kind={template.kind}
        templateName={template.name}
        subject={fillTemplate(template.subject, values)}
        body={fillTemplate(template.body, values)}
        missing={missingPlaceholders(`${template.subject}\n${template.body}`, values)}
        email={(person ? person.email : company.contactEmail).trim()}
        companyStatus={company.status}
        purpose={purpose}
        onLog={onLog}
      />
    </div>
  );
}

function FilledText({ kind, templateName, subject: filledSubject, body: filledBody, missing, email, companyStatus, purpose, onLog }: {
  kind: SponsorTemplate["kind"];
  templateName: string;
  subject: string;
  body: string;
  missing: string[];
  email: string;
  companyStatus: SponsorCompany["status"];
  purpose?: MessagePurpose;
  onLog: (preset: ActivityPreset) => void;
}) {
  /* Null follows the template, so late data such as the contact still arrives. */
  const [editedSubject, setSubject] = useState<string | null>(null);
  const [editedBody, setBody] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const textArea = useRef<HTMLTextAreaElement>(null);
  const subject = editedSubject ?? filledSubject;
  const body = editedBody ?? filledBody;
  const mailto = kind === "email" && email ? buildMailto(email, subject, body) : "";
  const canOpen = Boolean(mailto) && mailto.length <= MAX_MAILTO_LENGTH;

  async function copy() {
    const text = kind === "email" ? `Betreff: ${subject}\n\n${body}` : body;
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus("Kopiert.");
    } catch {
      textArea.current?.focus();
      textArea.current?.select();
      setCopyStatus("Kopieren nicht möglich. Der Text ist markiert, kopiere ihn von Hand.");
    }
  }

  function log() {
    if (purpose === "thanks") {
      /* A thank-you ends the conversation: no follow-up, and the entry starts with "Danke" so the list knows. */
      onLog({ title: "Danke als verschickt eintragen", kind, summary: `Danke-Nachricht „${templateName}“ verschickt.`, nextStep: "", nextStepOn: "" });
      return;
    }
    onLog({
      title: "Als verschickt eintragen",
      kind,
      summary: `Vorlage „${templateName}“ verschickt.`,
      ...(companyStatus === "idea" ? { newStatus: "contacted" as const } : {}),
      nextStep: "Nachfassen",
      nextStepOn: followUpDay(berlinDay(), FOLLOW_UPS[1].days),
    });
  }

  return (
    <>
      {missing.length ? <Alert tone="warning">Noch ohne Angabe: {missing.join(", ")}. Ergänze den Text oder die Firma.</Alert> : null}
      {kind === "email" ? (
        <Field label="Betreff">
          <input className="ui-input" value={subject} onChange={(event) => { setSubject(event.target.value); setCopyStatus(""); }} />
        </Field>
      ) : null}
      <Field label="Text" hint="Änderungen gelten nur für diese Nachricht, die Vorlage bleibt gleich.">
        <textarea ref={textArea} className="ui-input sponsor-template-filled-text" rows={9} value={body} onChange={(event) => { setBody(event.target.value); setCopyStatus(""); }} />
      </Field>
      <div className="sponsor-template-use-actions">
        {canOpen ? <a className="ui-btn" data-variant="primary" data-size="md" href={mailto}>E-Mail öffnen</a> : null}
        <Button variant={canOpen ? "secondary" : "primary"} onClick={() => { void copy(); }}>Text kopieren</Button>
        <Button variant="secondary" onClick={log}>Als verschickt eintragen</Button>
      </div>
      <p className="sponsor-template-copy-status" role="status" aria-live="polite">
        {copyStatus || (kind === "email" && !email
          ? "Keine E-Mail-Adresse eingetragen. Kopiere den Text."
          : mailto && !canOpen
            ? "Der Text ist für einen E-Mail-Link zu lang. Kopiere ihn in dein E-Mail-Programm."
            : "Abi Vault verschickt nichts. Das machst du selbst.")}
      </p>
    </>
  );
}
