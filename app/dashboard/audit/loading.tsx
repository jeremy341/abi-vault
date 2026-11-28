import { Page, SkeletonRows } from "@/components/kit";
import { AuditTabs } from "@/components/audit/AuditTabs";

export default function AuditLoading() {
  return (
    <Page title="Prüfung" eyebrow="Finanzen" description="Prüfdaten werden geladen …">
      <AuditTabs active="overview" />
      <SkeletonRows rows={5} label="Prüfdaten werden geladen …" />
    </Page>
  );
}
