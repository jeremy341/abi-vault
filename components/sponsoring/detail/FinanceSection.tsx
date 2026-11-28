"use client";

import { useState } from "react";
import { Alert, Button, ButtonLink, Section } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import type { SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { BookPaymentDialog } from "@/components/sponsoring/finance/BookPaymentDialog";

/** Shows whether a pledge has been paid and linked to a Finanzen booking. */
export function FinanceSection({ company, onChanged }: { company: SponsorCompany; onChanged: () => void }) {
  const { can } = useAccess();
  const [bookingOpen, setBookingOpen] = useState(false);
  const canCreateTransactions = can("createTransactions");
  const canEditSponsoring = can("sponsoring:edit");

  if (company.status !== "pledged" && company.status !== "paid") return null;

  if (company.status === "pledged") {
    return (
      <Section title="Finanzen" className="sponsoring-finance-section">
        <p className="ui-muted sponsoring-finance-note" role="status">Zugesagt, noch nicht bezahlt</p>
      </Section>
    );
  }

  if (company.ledgerTransactionId) {
    return (
      <Section title="Finanzen" className="sponsoring-finance-section">
        <Alert tone="success" action={can("viewOperationalTransactions") ? (
          <ButtonLink href="/dashboard/transactions" variant="secondary">Transaktionen öffnen</ButtonLink>
        ) : undefined}>
          In Finanzen gebucht
        </Alert>
      </Section>
    );
  }

  return (
    <Section title="Finanzen" className="sponsoring-finance-section">
      {canCreateTransactions && canEditSponsoring ? (
        <div className="sponsoring-finance-actions">
          <Button variant="primary" onClick={() => setBookingOpen(true)}>In Finanzen buchen</Button>
        </div>
      ) : (
        <p className="ui-muted sponsoring-finance-note" role="status">
          {canCreateTransactions
            ? "Noch nicht in Finanzen gebucht. Bitte ein Sponsoring-Mitglied mit Finanzzugriff um die Buchung bitten."
            : "Noch nicht in Finanzen gebucht. Bitte jemanden mit Finanzzugriff, die Zahlung zu buchen."}
        </p>
      )}
      {bookingOpen ? (
        <BookPaymentDialog
          company={company}
          onClose={() => setBookingOpen(false)}
          onBooked={() => { setBookingOpen(false); onChanged(); }}
        />
      ) : null}
    </Section>
  );
}
