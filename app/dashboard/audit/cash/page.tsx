import { Page } from "@/components/kit";
import { AuditError } from "@/components/audit/AuditError";
import { AuditTabs } from "@/components/audit/AuditTabs";
import { FilteredAuditTable, type AuditTableRow } from "@/components/audit/FilteredAuditTable";
import { listAuditCashCounts } from "@/features/audit/actions";
import { formatAuditDate, formatAuditMoney } from "@/features/audit/format";

const HEADERS = ["Gezählt am", "Kasse", "Buchbestand", "Gezählt", "Abweichung", "Gezählt von"];

export default async function AuditCashPage() {
  const result = await listAuditCashCounts();
  const rows: AuditTableRow[] = result.ok ? result.items.map((item) => ({
    id: item.id,
    date: item.countedAt,
    kind: BigInt(item.differenceMinor) === BigInt(0) ? "Ohne Abweichung" : "Mit Abweichung",
    person: item.countedByName,
    cells: [
      formatAuditDate(item.countedAt, true),
      item.walletName,
      formatAuditMoney(item.bookAmountMinor),
      formatAuditMoney(item.countedAmountMinor),
      formatAuditMoney(item.differenceMinor),
      item.countedByName,
    ],
  })) : [];

  return (
    <Page title="Kassenstürze" eyebrow="Prüfung" description="Erfasste Kassenstände mit Soll, Zählung und Abweichung.">
      <AuditTabs active="cash" />
      {result.ok ? (
        <FilteredAuditTable
          title="Kassenübersicht"
          description="Es werden ausschließlich Kassen und deren Kassenstürze angezeigt."
          headers={HEADERS}
          rows={rows}
          kindLabel="Abweichung"
          emptyTitle="Noch keine Kassenstürze"
          emptyDescription="Erfasste Zählungen erscheinen hier."
          csvName="pruefung-kassen.csv"
        />
      ) : <AuditError>Die Kassenstürze konnten nicht geladen werden.</AuditError>}
    </Page>
  );
}
