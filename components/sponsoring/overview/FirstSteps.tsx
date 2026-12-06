"use client";

import { Check } from "lucide-react";
import { Button, ButtonLink, Card, List, Row, Tile } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import type { SetupStep } from "./attention";

/** The setup of a new Sponsoring team, in order. The first open step carries the primary button. */
export function FirstSteps({ steps, title, onlyOpen = false, onGoal, onCompany }: {
  steps: SetupStep[];
  /** Once the team has started, only what is still missing is worth showing. */
  onlyOpen?: boolean;
  title: string;
  onGoal: () => void;
  onCompany: () => void;
}) {
  const { can } = useAccess();
  const done = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done)?.key;

  function action(step: SetupStep) {
    const variant = step.key === next ? "primary" as const : "secondary" as const;
    const lead = step.key === "goal" || step.key === "packages";
    if (!can(lead ? "sponsoring:manage" : "sponsoring:edit")) return undefined;
    if (step.key === "goal") return <Button variant={variant} onClick={onGoal}>Ziel festlegen</Button>;
    if (step.key === "company") return <Button variant={variant} onClick={onCompany}>Firma hinzufügen</Button>;
    if (step.key === "packages") return <ButtonLink variant={variant} href="/dashboard/w/sponsoring/packages">Zu den Paketen</ButtonLink>;
    return <ButtonLink variant={variant} href="/dashboard/w/sponsoring/templates">Zu den Vorlagen</ButtonLink>;
  }

  return (
    <Card title={title} description={onlyOpen ? undefined : `${done} von ${steps.length} erledigt`} flush clip>
      <List>
        {steps.map((step, index) => onlyOpen && step.done ? null : (
          <Row
            key={step.key}
            className="sponsor-step-row"
            leading={<Tile tone={step.done ? "solid" : undefined}>{step.done ? <Check /> : index + 1}</Tile>}
            title={step.title}
            subtitle={step.done ? "Erledigt" : !can(step.key === "goal" || step.key === "packages" ? "sponsoring:manage" : "sponsoring:edit") ? `${step.detail} Das übernimmt die Leitung.` : step.detail}
            actions={step.done ? undefined : action(step)}
          />
        ))}
      </List>
    </Card>
  );
}
