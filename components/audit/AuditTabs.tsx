import Link from "next/link";

const tabs = [
  { href: "/dashboard/audit", label: "Übersicht", value: "overview" },
  { href: "/dashboard/audit/transactions", label: "Buchungen", value: "transactions" },
  { href: "/dashboard/audit/receipts", label: "Belege", value: "receipts" },
  { href: "/dashboard/audit/cash", label: "Kassen", value: "cash" },
  { href: "/dashboard/audit/log", label: "Prüfprotokoll", value: "log" },
] as const;

export function AuditTabs({ active }: { active: (typeof tabs)[number]["value"] }) {
  return (
    <nav className="ui-tabs audit-tabs" aria-label="Bereich Prüfung">
      {tabs.map((tab) => (
        <Link
          key={tab.value}
          href={tab.href}
          className="ui-tab"
          data-active={tab.value === active || undefined}
          aria-current={tab.value === active ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
