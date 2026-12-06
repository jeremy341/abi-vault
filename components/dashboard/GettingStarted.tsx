"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Button, ButtonLink, Card, List, Meter, Tile } from "@/components/kit";
import { gettingStartedFlag } from "./device-flag";
import { progressText, type SetupChecklist } from "./setup-steps";
import { useDeviceFlag } from "./use-device-flag";

/** Open steps shown while the list is folded. Everything else is one tap away. */
const FOLDED_OPEN_STEPS = 3;

/**
 * Setup for a new class: what to do once, in a sensible order. It is not the ongoing work
 * ("Zu erledigen"). It disappears when every step is done and can be hidden per device;
 * the browser decides that only after the first render, so server and first paint match.
 */
export function GettingStarted({ checklist }: { checklist: SetupChecklist }) {
  const hidden = useDeviceFlag(gettingStartedFlag);
  const [showAll, setShowAll] = useState(false);
  if (hidden || checklist.complete || !checklist.total) return null;

  const open = checklist.steps.filter((step) => !step.done);
  const shown = showAll ? checklist.steps : open.slice(0, FOLDED_OPEN_STEPS);
  const canFold = checklist.steps.length > shown.length || showAll;
  const percent = Math.round((checklist.doneCount / checklist.total) * 100);

  return (
    <Card
      title="Erste Schritte"
      description="So richtet ihr eure Klasse in wenigen Minuten ein."
      flush
      clip
      className="start-card"
      aria-label="Erste Schritte"
      actions={<Button variant="ghost" size="sm" onClick={() => gettingStartedFlag.set(true)}>Ausblenden</Button>}
      footer={canFold ? (
        <Button variant="ghost" size="sm" aria-expanded={showAll} onClick={() => setShowAll((value) => !value)}>
          {showAll ? "Weniger anzeigen" : `Alle ${checklist.total} Schritte anzeigen`}
        </Button>
      ) : undefined}
    >
      <div className="start-progress">
        <Meter value={percent} label={progressText(checklist)} />
        <span className="start-progress-text">{progressText(checklist)}</span>
      </div>
      <List role="list">
        {shown.map((step) => {
          const index = checklist.steps.indexOf(step);
          const next = step.id === checklist.nextId;
          return (
            <div key={step.id} role="listitem" className="start-step" data-done={step.done || undefined} data-next={next || undefined}>
              <Tile tone={step.done ? "solid" : undefined}>{step.done ? <Check /> : <span className="start-number">{index + 1}</span>}</Tile>
              <div className="start-text">
                <span className="start-title">
                  {step.title}
                  {step.done ? <span className="start-done"> · erledigt</span> : null}
                </span>
                {step.done ? null : <span className="start-why">{step.why}</span>}
              </div>
              {step.done ? null : (
                <ButtonLink href={step.href} size="sm" variant={next ? "primary" : "secondary"} className="start-action">
                  {step.action}
                </ButtonLink>
              )}
            </div>
          );
        })}
      </List>
    </Card>
  );
}
