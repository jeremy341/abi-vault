import type { Metadata } from "next";
import { HelpPage } from "@/components/help/HelpPage";
import { reimbursementsAvailable } from "@/features/reimbursements/data/access";

export const metadata: Metadata = { title: "Hilfe · Abi Vault" };

/* Open to every signed-in person: the text is the same for all, and each link is checked against what the viewer may open. */
export default function Page() {
  return <HelpPage showReimbursements={reimbursementsAvailable()} />;
}
