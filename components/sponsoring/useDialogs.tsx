"use client";

import { useState, type ReactNode } from "react";
import { ActivityDialog } from "./ActivityDialog";
import { CompanyDetail } from "./CompanyDetail";
import { CompanyDialog } from "./CompanyDialog";
import { PlanStepDialog } from "./PlanStepDialog";
import { MessageDialog } from "./messages/MessageDialog";
import { OfferDialog } from "./offer/OfferDialog";
import type { MessagePurpose } from "@/features/sponsoring/thanks";
import type { ActivityPreset } from "./follow-up";
import type { SponsoringData } from "./shared";

type View =
  | { kind: "detail"; id: string }
  | { kind: "edit"; id: string | null }
  | { kind: "log"; id?: string; back?: string; preset?: ActivityPreset }
  | { kind: "plan"; id: string }
  | { kind: "offer"; id?: string; packageId?: string; back?: string }
  | { kind: "message"; id: string; purpose: MessagePurpose };

/** The windows of the Sponsoring pages, opened from any of them. */
export function useSponsorDialogs(data: SponsoringData | null, reload: () => void) {
  const [view, setView] = useState<View | null>(null);
  const close = () => setView(null);

  let node: ReactNode = null;
  if (data && view) {
    const company = "id" in view && view.id ? data.companies.find((item) => item.id === view.id) ?? null : null;
    if (view.kind === "detail" && company) {
      node = (
        <CompanyDetail
          company={company}
          activities={data.activities}
          onClose={close}
          onEdit={() => setView({ kind: "edit", id: company.id })}
          onLog={(preset) => setView({ kind: "log", id: company.id, back: company.id, preset })}
          onPlan={() => setView({ kind: "plan", id: company.id })}
          onOffer={() => setView({ kind: "offer", id: company.id, back: company.id })}
          onChanged={reload}
        />
      );
    } else if (view.kind === "edit") {
      node = <CompanyDialog key={view.id ?? "new"} company={company} onClose={close} onChanged={reload} />;
    } else if (view.kind === "log") {
      node = <ActivityDialog key={view.id ?? "any"} companies={data.companies} companyId={view.id} preset={view.preset} onClose={() => setView(view.back ? { kind: "detail", id: view.back } : null)} onChanged={reload} />;
    } else if (view.kind === "plan" && company) {
      node = <PlanStepDialog key={company.id} company={company} onClose={close} onChanged={reload} />;
    } else if (view.kind === "offer") {
      node = (
        <OfferDialog
          key={`${view.id ?? "any"}:${view.packageId ?? "any"}`}
          companies={data.companies}
          packages={data.packages}
          companyId={view.id}
          packageId={view.packageId}
          onClose={() => setView(view.back ? { kind: "detail", id: view.back } : null)}
          onLog={(id, preset) => setView({ kind: "log", id, back: view.back, preset })}
          onNewCompany={() => setView({ kind: "edit", id: null })}
        />
      );
    } else if (view.kind === "message" && company) {
      node = <MessageDialog key={`${company.id}:${view.purpose}`} company={company} purpose={view.purpose} onClose={close} onLog={(preset) => setView({ kind: "log", id: company.id, preset })} />;
    }
  }

  return {
    openDetail: (id: string) => setView({ kind: "detail", id }),
    openNew: () => setView({ kind: "edit", id: null }),
    openLog: (id?: string, preset?: ActivityPreset) => setView({ kind: "log", id, preset }),
    /** Ticks off the planned step: the contact is written down and the next step starts empty. */
    openDone: (id: string) => {
      const company = data?.companies.find((item) => item.id === id);
      setView({ kind: "log", id, preset: { title: "Schritt erledigt", doneStep: company?.nextStep || "Termin", nextStep: "", nextStepOn: "" } });
    },
    openPlan: (id: string) => setView({ kind: "plan", id }),
    /** The printable offer, from a company, from a package or from neither. */
    openOffer: (id?: string, packageId?: string, back?: string) => setView({ kind: "offer", id, packageId, back }),
    /** A ready-made thank-you or follow-up text for one company. */
    openMessage: (id: string, purpose: MessagePurpose) => setView({ kind: "message", id, purpose }),
    dialogs: node,
  };
}
