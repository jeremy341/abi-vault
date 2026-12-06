import { Suspense } from "react";
import { connection } from "next/server";
import { Card, Page, SkeletonRows } from "@/components/kit";
import { TransactionsView } from "@/features/finance/transactions/components/TransactionsView";
import { isBankDataEnabled } from "@/lib/open-banking/provider";

/* Whether bank data is switched on is only known on the server. With it off, the page must not
   ask the bank route at all: that answers 404 and shows up as an error in the browser. */
async function Transactions() {
  await connection();
  return <TransactionsView bankEnabled={isBankDataEnabled()} />;
}

export default function TransactionsPage() {
  return (
    <Suspense fallback={<Page title="Transaktionen" aria-busy="true"><Card flush><SkeletonRows rows={6} label="Transaktionen werden geladen…" /></Card></Page>}>
      <Transactions />
    </Suspense>
  );
}
