"use client";

import { useEffect, useState } from "react";
import { Button, Section } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { getTemplateContext, listSponsorTemplates, type SponsorTemplate } from "@/features/sponsoring/actions/templates";
import type { SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import type { ActivityPreset } from "../follow-up";
import { TemplateComposer } from "../templates/TemplateComposer";

export function TemplatesSection({ company, onLog }: { company: SponsorCompany; onLog: (preset: ActivityPreset) => void }) {
  const { can } = useAccess();
  const mayEdit = can("sponsoring:edit");
  const [templates, setTemplates] = useState<SponsorTemplate[] | null>(null);
  const [senderName, setSenderName] = useState("");
  const [open, setOpen] = useState(false);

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

  if (!mayEdit || !templates?.length) return null;

  return (
    <Section
      title="Anschreiben"
      className="sponsor-template-section"
      actions={<Button size="sm" onClick={() => setOpen((value) => !value)} aria-expanded={open}>{open ? "Schließen" : "Vorlage nutzen"}</Button>}
    >
      {open ? <TemplateComposer company={company} templates={templates} senderName={senderName} onLog={onLog} /> : null}
    </Section>
  );
}
