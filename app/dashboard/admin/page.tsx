import { notFound } from "next/navigation";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { requirePermission } from "@/lib/auth/permissions-server";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const allowed = await requirePermission("manageMemberships").then(() => true, () => false);
  if (!allowed) notFound();
  return <AdminDashboard />;
}
