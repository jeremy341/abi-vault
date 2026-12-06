"use client";

import { CalendarPlus, Share2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, EmptyState, Hero } from "@/components/kit";
import type { ContributionDue, ContributionPayment } from "@/features/contributions/actions/contributions";
import { studentDueEvents } from "@/features/contributions/calendar";
import { filterDues, summarizeDues } from "@/features/contributions/overview";
import { personStatement } from "@/features/contributions/statement";
import { berlinTodayIso } from "@/features/contributions/status";
import { CalendarExportDialog } from "./CalendarExportDialog";
import { ShareTextDialog } from "./ShareTextDialog";
import { contributionDate, contributionEuro, ContributionStatusBadge, paymentMethodLabel } from "./shared";

export function StudentContributions({ dues, payments }: {
  dues: ReadonlyArray<ContributionDue>;
  payments: ReadonlyArray<ContributionPayment>;
}) {
  const [dialog, setDialog] = useState<"calendar" | "statement" | null>(null);
  const summary = summarizeDues(dues);
  const sorted = filterDues(dues, "all");
  const next = dues.filter((due) => due.openAmountMinor > 0).sort((left, right) => left.dueOn.localeCompare(right.dueOn))[0];
  return (
    <>
      {/* With a single open amount the card below already says everything. */}
      {summary.openCount > 1 && next ? (
        <Hero
          label="Du hast noch offen"
          value={contributionEuro(summary.openMinor)}
          facts={[
            { label: next.status === "überfällig" ? "Überfällig seit" : "Nächste Fälligkeit", value: contributionDate(next.dueOn), detail: next.planTitle, tone: next.status === "überfällig" ? "danger" : undefined },
            { label: "Offene Beiträge", value: String(summary.openCount) },
          ]}
        />
      ) : null}
      <Card
        title="Deine Beiträge"
        count={dues.length}
        actions={dues.length ? (
          <>
            {summary.openCount ? <Button size="sm" onClick={() => setDialog("calendar")}><CalendarPlus aria-hidden="true" /> In den Kalender</Button> : null}
            <Button size="sm" onClick={() => setDialog("statement")}><Share2 aria-hidden="true" /> Übersicht teilen</Button>
          </>
        ) : undefined}
        flush
      >
        {dues.length === 0 ? (
          <EmptyState
            size="sm"
            title="Für dich ist gerade kein Beitrag eingetragen"
            description="Wenn die Finanzleitung einen Beitrag für dich anlegt, erscheint er hier."
          />
        ) : (
          <ul className="contribution-student-list">
            {sorted.map((due) => {
              const ownPayments = payments.filter((payment) => payment.dueId === due.dueId);
              return (
                <li className="contribution-student-item" key={due.dueId}>
                  <div className="contribution-student-heading">
                    <div className="contribution-student-title">
                      <h2>{due.planTitle}</h2>
                    </div>
                    <ContributionStatusBadge status={due.status} />
                  </div>

                  <dl className="contribution-student-facts">
                    <div><dt>Dein Beitrag</dt><dd>{contributionEuro(due.dueAmountMinor)}</dd></div>
                    <div><dt>Bezahlt</dt><dd>{contributionEuro(due.paidAmountMinor)}</dd></div>
                    <div><dt>Offen</dt><dd>{contributionEuro(due.openAmountMinor)}</dd></div>
                    <div><dt>Fällig am</dt><dd>{contributionDate(due.dueOn)}</dd></div>
                  </dl>

                  <p className="contribution-pay-guidance">
                    {due.planDescription
                      ? <>Zahlungshinweis: {due.planDescription}</>
                      : "Bitte frage die Finanzleitung, wie und wo du deinen Beitrag bezahlen kannst."}
                  </p>

                  <section className="contribution-student-payments" aria-label={`Zahlungen für ${due.planTitle}`}>
                    <h3>Zahlungen</h3>
                    {ownPayments.length === 0 ? (
                      <p className="ui-muted">Noch keine Zahlung erfasst.</p>
                    ) : (
                      <ul>
                        {ownPayments.map((payment) => (
                          <li key={payment.id} data-voided={Boolean(payment.voidedAt) || undefined}>
                            <span className="contribution-payment-main">
                              <b>{contributionEuro(payment.amountMinor)}</b>
                              <span>{contributionDate(payment.paidOn)} · {paymentMethodLabel(payment.method)}</span>
                              {payment.note ? <span>{payment.note}</span> : null}
                            </span>
                            {payment.voidedAt ? (
                              <span className="contribution-payment-void">
                                <Badge>Rückgängig</Badge>
                                <span>{payment.voidReason}</span>
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {dialog === "calendar" ? (
        <CalendarExportDialog
          title="Deine Fälligkeiten in den Kalender"
          description="Für jeden Beitrag, bei dem du noch etwas zahlen musst."
          events={studentDueEvents(dues, berlinTodayIso())}
          fileName="meine-beitraege.ics"
          calendarName="Abi Vault: Meine Beiträge"
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "statement" ? (
        <ShareTextDialog
          title="Deine Beitragsübersicht"
          description="Zum Beispiel für deine Eltern: was du bezahlt hast und was noch offen ist."
          variants={[{ value: "statement", label: "Übersicht", text: personStatement({ dues, payments, today: berlinTodayIso() }) }]}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}
