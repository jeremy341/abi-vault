import type { ReactNode } from "react";
import AbiLogo from "@/components/AbiLogo";
import { AbiMark } from "@/components/AbiMark";
import ThemeToggle from "@/components/ThemeToggle";
import { InlineLoading } from "@/components/ui/loading-state";

/** One surface for entry, every Clerk step, and the transition into the workspace. */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="auth-canvas">
      <div className="auth-visual" aria-hidden="true"><AbiMark bare /></div>
      <div className="auth-stack">
        <div className="auth-identity"><AbiLogo /><ThemeToggle /></div>
        {children}
      </div>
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
