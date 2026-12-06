"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EmptyState, ModalBody, ModalCancel, ModalFooter, ModalHeader } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { getTemplateContext, listSponsorTemplates, type SponsorTemplate } from "@/features/sponsoring/actions/templates";
import { templateFor, type MessagePurpose } from "@/features/sponsoring/thanks";
import type { SponsorCompany } from "@/features/sponsoring/types";
import type { ActivityPreset } from "../follow-up";
import { TemplateComposer } from "../templates/TemplateComposer";

const TEXT: Record<MessagePurpose, { title: string; hint: string }> = {
  thanks: { title: "Danke sagen", hint: "Danke nach der Zahlung zeigt der Firma, dass ihr das Geld ernst nehmt. Prüfe den Text, dann kopierst du ihn oder öffnest dein E-Mail-Programm." },
  followup: { title: "Nachfassen", hint: "Eine kurze, freundliche Nachfrage reicht oft. Prüfe den Text, dann kopierst du ihn oder öffnest dein E-Mail-Programm." },
};

type Loaded = { templates: SponsorTemplate[]; senderName: string } | "failed" | null;

/** One ready-made message for one company, taken from the templates. Nothing is sent from here. */
export function MessageDialog({ company, purpose, onClose, onLog }: {
  company: SponsorCompany;
  purpose: MessagePurpose;
  onClose: () => void;
  onLog: (preset: ActivityPreset) => void;
}) {
  const [loaded, setLoaded] = useState<Loaded>(null);

  useEffect(() => {
    let live = true;
    Promise.all([listSponsorTemplates(), getTemplateContext()])
      .then(([templates, context]) => {
        if (!live) return;
        setLoaded(templates.ok ? { templates: templates.templates, senderName: context.ok ? context.displayName : "" } : "failed");
      })
      .catch(() => { if (live) setLoaded("failed"); });
    return () => { live = false; };
  }, []);

  const ready = loaded && loaded !== "failed" && loaded.templates.length ? loaded : null;
  const match = ready ? templateFor(ready.templates, purpose) : null;

  return (
    <Dialog dialogClassName="sponsor-dialog" label={TEXT[purpose].title} size="lg" onClose={onClose}>
      <ModalHeader title={TEXT[purpose].title} description={company.name} />
      <ModalBody className="ui-form">
        {loaded === null ? (
          <p className="ui-muted" role="status">Vorlagen werden geladen …</p>
        ) : loaded === "failed" ? (
          <EmptyState size="sm" title="Vorlagen nicht verfügbar" description="Die Vorlagen konnten nicht geladen werden. Schließe das Fenster und versuche es noch einmal." />
        ) : !ready ? (
          <EmptyState
            size="sm"
            title="Noch keine Vorlage"
            description="Lege unter Angebote › Vorlagen einen Text an oder starte dort mit den Beispielvorlagen. Darin sind Anfrage, Nachfassen und Danke schon vorbereitet."
            action={<Link className="ui-btn" data-variant="primary" data-size="md" href="/dashboard/w/sponsoring/templates">Zu den Vorlagen</Link>}
          />
        ) : (
          <>
            <p className="ui-muted">{TEXT[purpose].hint}</p>
            {match ? null : <p className="ui-muted">Keine Vorlage mit „{purpose === "thanks" ? "Danke" : "Nachfassen"}“ im Namen gefunden. Wähle unten eine passende aus.</p>}
            <TemplateComposer company={company} templates={ready.templates} senderName={ready.senderName} initialTemplateId={match?.id} purpose={purpose} onLog={onLog} />
          </>
        )}
      </ModalBody>
      <ModalFooter>
        <ModalCancel>Schließen</ModalCancel>
      </ModalFooter>
    </Dialog>
  );
}
