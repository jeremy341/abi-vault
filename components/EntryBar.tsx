import type { ReactNode } from "react";
import AbiLogo from "@/components/AbiLogo";
import ThemeToggle from "@/components/ThemeToggle";

/** The only chrome on pages outside the app: the name, the theme switch, one action. */
export default function EntryBar({ children }: { children?: ReactNode }) {
  return (
    <header className="entry-bar">
      <AbiLogo />
      <div className="entry-bar-actions">
        <ThemeToggle />
        {children}
      </div>
    </header>
  );
}
