import { Card, SkeletonRows } from "@/components/kit";
import { AuditPage } from "@/components/audit/AuditPage";

export default function AuditLoading() {
  return (
    <AuditPage aria-busy>
      <Card flush><SkeletonRows rows={6} label="Prüfdaten werden geladen …" /></Card>
    </AuditPage>
  );
}
