"use client";

import { Button, Card, EmptyState, Page } from "@/components/kit";

export default function ReimbursementError({ reset }: { reset: () => void }) {
  return <Page title="Erstattungen"><Card><EmptyState title="Anträge konnten nicht geladen werden"
    description="Deine Anträge bleiben erhalten. Versuche, die Übersicht neu zu laden."
    action={<Button onClick={reset}>Erneut versuchen</Button>} /></Card></Page>;
}
