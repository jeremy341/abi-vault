"use client";

import { useState, type ReactNode } from "react";
import { ActivityDialog } from "./ActivityDialog";
import { CompanyDetail } from "./CompanyDetail";
import { CompanyDialog } from "./CompanyDialog";
import { PlanStepDialog } from "./PlanStepDialog";
import type { ActivityPreset } from "./follow-up";
import type { SponsoringData } from "./shared";

type View =
  | { kind: "detail"; id: string }
  | { kind: "edit"; id: string | null }
  | { kind: "log"; id?: string; back?: string; preset?: ActivityPreset }
  | { kind: "plan"; id: string };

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
          onChanged={reload}
        />
      );
    } else if (view.kind === "edit") {
      node = <CompanyDialog key={view.id ?? "new"} company={company} onClose={close} onChanged={reload} />;
    } else if (view.kind === "log") {
      node = <ActivityDialog key={view.id ?? "any"} companies={data.companies} companyId={view.id} preset={view.preset} onClose={() => setView(view.back ? { kind: "detail", id: view.back } : null)} onChanged={reload} />;
    } else if (view.kind === "plan" && company) {
      node = <PlanStepDialog key={company.id} company={company} onClose={close} onChanged={reload} />;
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
    dialogs: node,
  };
}
