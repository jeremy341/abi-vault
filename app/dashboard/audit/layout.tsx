import { guardRoute } from "@/lib/auth/access";

export default async function AuditLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await guardRoute("viewAuditArea");
  return children;
}
