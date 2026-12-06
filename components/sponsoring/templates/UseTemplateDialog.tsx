"use client";

import { useState } from "react";
import { Button, EmptyState, Field, ModalBody, ModalFooter, ModalHeader, ModalCancel, SearchSelect } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import type { SponsorTemplate } from "@/features/sponsoring/actions/templates";
import type { SponsorCompany } from "@/features/sponsoring/types";
import type { ActivityPreset } from "../follow-up";
import { TemplateComposer } from "./TemplateComposer";

/** Starts from the template: choose a company, then check the filled text. */
export function UseTemplateDialog({ template, templates, companies, senderName, onClose, onLog, onNewCompany }: {
  template: SponsorTemplate;
  templates: SponsorTemplate[];
  companies: SponsorCompany[];
  senderName: string;
  onClose: () => void;
  onLog: (companyId: string, preset: ActivityPreset) => void;
  onNewCompany: () => void;
}) {
  const [companyId, setCompanyId] = useState("");
  const company = companies.find((item) => item.id === companyId) ?? null;

  return (
    <Dialog dialogClassName="sponsor-dialog" label="Vorlage verwenden" size="lg" onClose={onClose}>
      <ModalHeader title="Vorlage verwenden" description={template.name} />
      <ModalBody className="ui-form">
        {companies.length ? (
          <>
            <Field label="Für welche Firma?">
              <SearchSelect value={companyId} onChange={setCompanyId} placeholder="Firma suchen …" options={companies.map((item) => ({ value: item.id, label: item.name }))} />
            </Field>
            {company ? (
              <TemplateComposer
                key={company.id}
                company={company}
                templates={templates}
                senderName={senderName}
                initialTemplateId={template.id}
                onLog={(preset) => onLog(company.id, preset)}
              />
            ) : (
              <p className="ui-muted">Firma, Ansprechperson, Paket und Betrag werden dann eingesetzt.</p>
            )}
          </>
        ) : (
          <EmptyState size="sm" title="Noch keine Firma" description="Trage zuerst eine Firma ein, an die das Schreiben gehen soll." action={<Button variant="primary" onClick={onNewCompany}>Firma hinzufügen</Button>} />
        )}
      </ModalBody>
      <ModalFooter>
        <ModalCancel>Schließen</ModalCancel>
      </ModalFooter>
    </Dialog>
  );
}
