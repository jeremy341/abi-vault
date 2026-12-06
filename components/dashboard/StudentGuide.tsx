"use client";

import { Button, Card, Facts } from "@/components/kit";
import { studentGuideFlag } from "./device-flag";
import { useDeviceFlag } from "./use-device-flag";

/* Plain words for what a student sees here, and why the rest stays with the committee. */
export const STUDENT_GUIDE_ITEMS = [
  { label: "Ergebnis", value: "Das ist das Geld, das die Klasse zusammen hat: alle Einnahmen minus alle Ausgaben." },
  { label: "Einnahmen und Ausgaben", value: "Einnahmen ist Geld, das in die Kasse kommt, zum Beispiel ein Beitrag. Ausgaben ist Geld, das die Klasse bezahlt hat." },
  { label: "Ziele", value: "Hier steht, wofür die Klasse sammelt. Der Balken zeigt, wie viel schon da ist." },
  { label: "Warum siehst du nicht alles?", value: "Belege und einzelne Kassen sehen nur die Leute aus dem Komitee, weil auf einem Beleg private Angaben stehen können. Bei Fragen zu einer Buchung frag eure Finanzleute." },
] as const;

/** A short guide for students, shown once until they tap "Verstanden". No private data and no controls. */
export function StudentGuide() {
  const hidden = useDeviceFlag(studentGuideFlag);
  if (hidden) return null;
  return (
    <Card
      title="So liest du diese Seite"
      description="Du siehst, was für alle in der Klasse sichtbar ist."
      className="start-card"
      aria-label="So liest du diese Seite"
      actions={<Button variant="ghost" size="sm" onClick={() => studentGuideFlag.set(true)}>Verstanden</Button>}
    >
      <Facts stacked items={STUDENT_GUIDE_ITEMS.map((item) => ({ label: item.label, value: item.value }))} />
    </Card>
  );
}
