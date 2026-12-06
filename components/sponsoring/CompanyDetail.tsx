"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Alert, Button, Facts, List, ModalBody, ModalFooter, ModalHeader, Row, Section } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { Dialog } from "@/components/ui/dialog";
import { deleteActivity, type SponsorActivity, type SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { ACTIVITY_LABELS } from "@/features/sponsoring/schemas/sponsoring";
import { ContactsSection } from "./detail/ContactsSection";
import { DocumentsSection } from "./detail/DocumentsSection";
import { FinanceSection } from "./detail/FinanceSection";
import { TemplatesSection } from "./detail/TemplatesSection";
import { StatusBadge, dateOrDash, euroOrDash, isOpen } from "./shared";
import type { ActivityPreset } from "./follow-up";

/** One company with everything known about it and every contact so far. */
export function CompanyDetail({ company, activities, onClose, onEdit, onLog, onPlan, onOffer, onChanged }: {
  company: SponsorCompany;
  activities: SponsorActivity[];
  onClose: () => void;
  onEdit: () => void;
  onLog: (preset?: ActivityPreset) => void;
  onPlan: () => void;
  onOffer: () => void;
  onChanged: () => void;
}) {
  const { can } = useAccess();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mine = activities.filter((item) => item.companyId === company.id);

  async function remove(id: string) {
    if (busy) return;
    setBusy(true);
    const result = await deleteActivity(id).catch(() => null);
    setBusy(false);
    if (!result?.ok) { setError("Der Eintrag konnte nicht gelöscht werden."); return; }
    setError("");
    onChanged();
  }

  return (
    <Dialog dialogClassName="sponsor-dialog" label={company.name} size="lg" onClose={onClose}>
      <ModalHeader title={<span className="sponsor-company-detail-title">{company.name}</span>} description={company.branch || undefined} />
      <ModalBody className="ui-form">
        <div className="sponsor-detail-status">
          <StatusBadge status={company.status} />
          {can("sponsoring:edit") && isOpen(company) ? <Button size="sm" onClick={onPlan}>{company.nextStep || company.nextStepOn ? "Schritt ändern" : "Nächsten Schritt planen"}</Button> : null}
        </div>
        <Facts
          items={[
            { label: "Ansprechperson", value: company.contactName || "–" },
            { label: "Zuständig", value: company.ownerName ?? "Niemand" },
            { label: "E-Mail", value: company.contactEmail ? <a href={`mailto:${company.contactEmail}`}>{company.contactEmail}</a> : "–" },
            { label: "Telefon", value: company.contactPhone ? <a href={`tel:${company.contactPhone.replace(/\s/g, "")}`}>{company.contactPhone}</a> : "–" },
            { label: "Angefragt", value: euroOrDash(company.askedMinor) },
            { label: "Paket", value: company.packageName ?? "–" },
            { label: "Zugesagt", value: euroOrDash(company.pledgedMinor) },
            { label: "Nächster Schritt", value: company.nextStep ? `${company.nextStep}${company.nextStepOn ? ` · ${dateOrDash(company.nextStepOn)}` : ""}` : "–" },
            { label: "Letzter Kontakt", value: dateOrDash(company.lastContactOn) },
          ]}
        />
        {company.notes ? <p className="ui-muted sponsor-company-notes">{company.notes}</p> : null}

        {/* Each section is its own file under ./detail and renders nothing until it has something to show. */}
        <ContactsSection company={company} onChanged={onChanged} />
        <FinanceSection company={company} onChanged={onChanged} />
        <TemplatesSection company={company} onLog={onLog} />
        {can("sponsoring:edit") && isOpen(company) ? (
          <Section title="Angebot" actions={<Button size="sm" onClick={onOffer}>Angebot erstellen</Button>}>
            <p className="ui-muted">Eine Seite mit Paket, Betrag und Leistungen. Du druckst sie aus oder speicherst sie als PDF.</p>
          </Section>
        ) : null}
        <DocumentsSection company={company} onChanged={onChanged} />

        <section aria-label="Verlauf">
          <h3 className="ui-subhead">Verlauf</h3>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {mine.length ? (
            <List>
              {mine.map((item) => (
                <Row
                  key={item.id}
                  title={`${ACTIVITY_LABELS[item.kind]} · ${dateOrDash(item.occurredOn)}`}
                  subtitle={`${item.summary} (${item.authorName})`}
                  actions={item.canDelete && can("sponsoring:edit") ? (
                    <Button size="sm" variant="ghost" iconOnly onClick={() => remove(item.id)} disabled={busy} aria-label="Eintrag löschen"><Trash2 aria-hidden="true" /></Button>
                  ) : undefined}
                />
              ))}
            </List>
          ) : (
            <p className="ui-muted">Noch kein Kontakt eingetragen.</p>
          )}
        </section>
      </ModalBody>
      <ModalFooter>
        <Button onClick={onClose}>Schließen</Button>
        {can("sponsoring:edit") ? <Button onClick={onEdit}>Bearbeiten</Button> : null}
        {can("sponsoring:edit") ? <Button variant="primary" onClick={() => onLog()}>Kontakt erfassen</Button> : null}
      </ModalFooter>
    </Dialog>
  );
}
