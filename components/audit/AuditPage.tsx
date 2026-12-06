import type { ReactNode } from "react";
import { Page } from "@/components/kit";
import { AuditTabs } from "./AuditTabs";

/** Every Prüfung screen shares one title; the views below it say which part is open. */
export function AuditPage({ description, actions, children, ...props }: { description?: string; actions?: ReactNode; children: ReactNode; "aria-busy"?: boolean }) {
  return (
    <Page title="Prüfung" description={description} actions={actions} {...props}>
      <AuditTabs />
      {children}
    </Page>
  );
}
