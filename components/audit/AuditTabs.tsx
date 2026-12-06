"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/* Five technical views, three plain things. Every address still works. */
const groups = [
  { href: "/dashboard/audit", label: "Überblick", exact: true, parts: [] },
  {
    href: "/dashboard/audit/transactions",
    label: "Buchungen und Belege",
    parts: [
      { href: "/dashboard/audit/transactions", label: "Buchungen" },
      { href: "/dashboard/audit/receipts", label: "Belege" },
    ],
  },
  {
    href: "/dashboard/audit/cash",
    label: "Kasse und Änderungen",
    parts: [
      { href: "/dashboard/audit/cash", label: "Kassenzählungen" },
      { href: "/dashboard/audit/log", label: "Änderungsverlauf" },
    ],
  },
] as const;

const inside = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** The views inside Prüfung. Quieter than the section tabs above them. */
export function AuditTabs() {
  const pathname = usePathname();
  const current = groups.find((group) => ("exact" in group ? pathname === group.href : group.parts.some((part) => inside(pathname, part.href))));
  const active = current ?? groups[0];

  return (
    <>
      <nav className="audit-tabs" aria-label="Bereiche der Prüfung">
        {groups.map((group) => (
          <Link
            key={group.href}
            href={group.href}
            className="audit-tab"
            aria-current={group === active ? "page" : undefined}
          >
            {group.label}
          </Link>
        ))}
      </nav>
      {active.parts.length ? (
        <nav className="audit-parts" aria-label={`${active.label}: Ansicht wählen`}>
          {active.parts.map((part) => (
            <Link key={part.href} href={part.href} className="audit-part" aria-current={inside(pathname, part.href) ? "page" : undefined}>
              {part.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </>
  );
}
