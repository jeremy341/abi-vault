import type { ReactNode } from "react";
import AbiLogo from "@/components/AbiLogo";
import ThemeToggle from "@/components/ThemeToggle";
import { Card } from "@/components/kit";
import { InlineLoading } from "@/components/ui/loading-state";

/** One surface for entry, every Clerk step, and the transition into the workspace. */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="auth-canvas">
      <Card className="auth-card" aria-label="Abi Vault">
        <div className="auth-stack">
          <div className="auth-identity"><AbiLogo /><ThemeToggle /></div>
          {children}
        </div>
      </Card>
    </main>
  );
}

export function AuthProgress({ title, label }: { title: string; label: string }) {
  return (
    <div className="auth-progress">
      <h1 className="auth-title">{title}</h1>
      <InlineLoading label={label} />
    </div>
  );
}

export function WorkspaceOpening() {
  return <AuthProgress title="Dein Arbeitsbereich" label="Die Übersicht wird geladen …" />;
}
