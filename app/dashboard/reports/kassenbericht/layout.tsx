import { guardRoute } from "@/lib/auth/access";

export default async function KassenberichtLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await guardRoute("exportData");
  return children;
}
