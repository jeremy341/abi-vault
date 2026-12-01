"use client";
import { useState } from "react";
import { getReimbursementHistory } from "@/features/reimbursements/actions/queries";
import type { ReimbursementEvent } from "@/features/reimbursements/schemas/types";
import { dateLabel } from "./format";

const labels: Record<ReimbursementEvent["event"], string> = {
  submitted: "Eingereicht", correction_requested: "Korrektur angefordert", resubmitted: "Erneut eingereicht",
  withdrawn: "Zurückgezogen", completed: "Als erstattet markiert", linked: "Buchung zugeordnet", unlinked: "Zuordnung gelöst",
};
export function RequestHistory({ id }: { id: string }) {
  const [events, setEvents] = useState<ReimbursementEvent[] | null>(null);
  const [error, setError] = useState(false);
  return <details onToggle={async (e) => {
    if (!e.currentTarget.open || events) return;
    setError(false);
    try { setEvents(await getReimbursementHistory(id)); } catch { setError(true); }
  }}>
    <summary>Verlauf anzeigen</summary>
    {events ? <ol>{events.map((event, i) => <li key={i}>
      {labels[event.event]} · {dateLabel(event.happened_at)}{event.actor_name && " · " + event.actor_name}
    </li>)}</ol> : <span role="status">{error ? "Verlauf nicht verfügbar." : "Verlauf wird geladen …"}</span>}
  </details>;
}
