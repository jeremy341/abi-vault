"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Field, Select } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { getTemplateContext, listSponsorTemplates, type SponsorTemplate } from "@/features/sponsoring/actions/templates";
import { fillTemplate } from "@/features/sponsoring/templates/fill";
import type { SponsorCompany } from "@/features/sponsoring/actions/sponsoring";

const MAX_MAILTO_LENGTH = 1800;

export function TemplatesSection({ company }: { company: SponsorCompany; onChanged: () => void }) {
  const { can } = useAccess();
  const mayEdit = can("sponsoring:edit");
  const [templates, setTemplates] = useState<SponsorTemplate[] | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [senderName, setSenderName] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const filledTextArea = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!mayEdit) return;
    let active = true;
    Promise.all([
      listSponsorTemplates().catch(() => null),
      getTemplateContext().catch(() => null),
    ]).then(([result, context]) => {
      if (!active) return;
      setTemplates(result?.ok ? result.templates : []);
      if (context?.ok) setSenderName(context.displayName);
    });
    return () => { active = false; };
  }, [mayEdit]);

  const template = useMemo(() => templates?.find((item) => item.id === selectedId) ?? templates?.[0] ?? null, [templates, selectedId]);
  if (!mayEdit || !templates?.length || !template) return null;

  const values = {
    firma: company.name,
    ansprechperson: company.contactName,
    paket: company.packageName,
    pledgedMinor: company.pledgedMinor,
    askedMinor: company.askedMinor,
    absender: senderName,
  };
  const filledSubject = fillTemplate(template.subject, values);
  const filledBody = fillTemplate(template.body, values);
  const copiedText = template.kind === "email" ? `Betreff: ${filledSubject}\n\n${filledBody}` : filledBody;
  const email = company.contactEmail.trim();
  const mailto = template.kind === "email" && email
    ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(filledSubject)}&body=${encodeURIComponent(filledBody)}`
    : "";
  const canOpenEmail = Boolean(mailto && mailto.length <= MAX_MAILTO_LENGTH);

  async function copy() {
    setCopyStatus("");
    try {
      await navigator.clipboard.writeText(copiedText);
      setCopyStatus("Kopiert");
      return;
    } catch {
      const textArea = filledTextArea.current;
      if (!textArea) { setCopyStatus("Kopieren nicht möglich. Markiere den Text und kopiere ihn."); return; }
      const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const selectionStart = textArea.selectionStart;
      const selectionEnd = textArea.selectionEnd;
      try {
        textArea.focus();
        textArea.select();
        const copied = document.execCommand("copy");
        textArea.setSelectionRange(selectionStart, selectionEnd);
        previousFocus?.focus();
        setCopyStatus(copied ? "Kopiert" : "Kopieren nicht möglich. Markiere den Text und kopiere ihn.");
      } catch {
        previousFocus?.focus();
        setCopyStatus("Kopieren nicht möglich. Markiere den Text und kopiere ihn.");
      }
    }
  }

  return (
    <section className="sponsor-template-use" aria-labelledby="sponsor-template-use-title">
      <h3 id="sponsor-template-use-title" className="ui-subhead">Vorlage nutzen</h3>
      <Field label="Vorlage">
        <Select
          aria-label="Vorlage auswählen"
          value={template.id}
          onChange={(value) => { setSelectedId(value); setCopyStatus(""); }}
          options={templates.map((item) => ({ value: item.id, label: `${item.name} · ${item.kind === "email" ? "E-Mail" : "Brief"}` }))}
        />
      </Field>
      <Field label="Ausgefüllter Text">
        <textarea ref={filledTextArea} className="ui-input sponsor-template-filled-text" aria-label="Ausgefüllter Vorlagentext" rows={6} value={copiedText} readOnly />
      </Field>
      <div className="sponsor-template-use-actions">
        <Button onClick={copy}>Text kopieren</Button>
        {canOpenEmail ? <a className="ui-btn" data-variant="primary" href={mailto}>E-Mail öffnen</a> : null}
      </div>
      {copyStatus ? <p className="sponsor-template-copy-status" role="status" aria-live="polite">{copyStatus}</p> : null}
      {mailto && !canOpenEmail ? <Alert>Der Text ist für einen E-Mail-Link zu lang. Kopiere ihn in dein E-Mail-Programm.</Alert> : null}
    </section>
  );
}
