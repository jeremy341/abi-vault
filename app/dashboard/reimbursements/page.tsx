import { redirect } from "next/navigation";
import { ReimbursementsPage } from "@/components/reimbursements/ReimbursementsPage";
import { listReimbursements } from "@/features/reimbursements/actions/queries";
import { reimbursementsAvailable } from "@/features/reimbursements/data/access";

export default async function ReimbursementsRoute() {
  if (!reimbursementsAvailable()) redirect("/dashboard");
  const { requests, canReview } = await listReimbursements();
  return <ReimbursementsPage requests={requests} canReview={canReview} />;
}
