import { Suspense } from "react";
import { Card, Page, SkeletonRows } from "@/components/kit";
import { ReceiptsView } from "@/features/receipts/components/ReceiptsView";

export default function ReceiptsPage() {
  return (
    <Suspense fallback={<Page title="Belege" aria-busy="true"><Card flush><SkeletonRows rows={4} label="Belege werden geladen…" /></Card></Page>}>
      <ReceiptsView />
    </Suspense>
  );
}
