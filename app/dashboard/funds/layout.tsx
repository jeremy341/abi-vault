import { guardRoute } from "@/lib/auth/access";

export default async function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  await guardRoute("viewOperationalTransactions");
  return children;
}
