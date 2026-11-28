import { Alert } from "@/components/kit";
import { AuditRefreshButton } from "./AuditRefreshButton";

export function AuditError({ children }: { children: string }) {
  return <Alert tone="danger" action={<AuditRefreshButton />}>{children}</Alert>;
}
