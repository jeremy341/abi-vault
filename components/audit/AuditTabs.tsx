"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/dashboard/audit", label: "Übersicht" },
  { href: "/dashboard/audit/transactions", label: "Buchungen" },
  { href: "/dashboard/audit/receipts", label: "Belege" },
  { href: "/dashboard/audit/cash", label: "Kassen" },
  { href: "/dashboard/audit/log", label: "Protokoll" },
] as const;

/** The views inside Prüfung. Quieter than the section tabs above them. */
export function AuditTabs() {
  const pathname = usePathname();
  return (
    <nav className="audit-tabs" aria-label="Ansichten der Prüfung">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className="audit-tab"
          aria-current={tab.href === pathname ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
