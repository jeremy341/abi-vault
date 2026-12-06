import { SPONSOR_STATUSES, SPONSOR_STATUS_LABELS, type SponsorStatus } from "@/features/sponsoring/schemas/sponsoring";

/** What each Stand means, in the words a class would use. The order is the order of a conversation. */
export const STATUS_HELP: Record<SponsorStatus, string> = {
  idea: "Die Firma steht auf eurer Liste. Ihr habt noch nicht geschrieben.",
  contacted: "Ihr habt die Firma angeschrieben und wartet auf eine Antwort.",
  replied: "Die Firma hat sich gemeldet, aber noch nichts entschieden.",
  negotiating: "Ihr sprecht gerade über Paket und Betrag.",
  pledged: "Die Firma hat fest versprochen zu zahlen. Das Geld ist noch nicht da.",
  paid: "Das Geld ist angekommen.",
  declined: "Die Firma macht dieses Mal nicht mit.",
};

/** A folded explanation, so the words on this page are never a riddle. */
export function StatusLegend({ intro }: { intro?: string }) {
  return (
    <details className="sponsor-fold sponsor-legend">
      <summary>Was bedeuten die Stände?</summary>
      {intro ? <p className="ui-muted">{intro}</p> : null}
      <dl>
        {SPONSOR_STATUSES.map((status) => (
          <div key={status}>
            <dt>{SPONSOR_STATUS_LABELS[status].label}</dt>
            <dd>{STATUS_HELP[status]}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
