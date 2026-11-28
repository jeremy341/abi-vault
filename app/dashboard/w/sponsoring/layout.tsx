import { guardWorkspaceRoute } from "@/lib/auth/access";

export default async function SponsoringLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await guardWorkspaceRoute("sponsoring:view");
  return children;
}
