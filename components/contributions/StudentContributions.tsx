"use client";

import { Badge, Card, EmptyState } from "@/components/kit";
import type { ContributionDue, ContributionPayment } from "@/features/contributions/actions/contributions";
import { contributionDate, contributionEuro, ContributionStatusBadge, paymentMethodLabel } from "./shared";

export function StudentContributions({ dues, payments }: {
  dues: ReadonlyArray<ContributionDue>;
  payments: ReadonlyArray<ContributionPayment>;
}) {
  return (
    <Card title="Deine Beiträge" count={dues.length} flush>
      {dues.length === 0 ? (
        <EmptyState
          size="sm"
          title="Für dich ist gerade kein Beitrag eingetragen"
          description="Wenn die Finanzleitung einen Beitrag für dich anlegt, erscheint er hier."
        />
      ) : (
        <ul className="contribution-student-list">
          {dues.map((due) => {
            const ownPayments = payments.filter((payment) => payment.dueId === due.dueId);
            return (
              <li className="contribution-student-item" key={due.dueId}>
                <div className="contribution-student-heading">
                  <div className="contribution-student-title">
                    <h2>{due.planTitle}</h2>
                    <span>{due.planDescription ? "Beitragsinformation steht unten." : "Klassenbeitrag"}</span>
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
                              <Badge>Storniert</Badge>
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
  );
}
