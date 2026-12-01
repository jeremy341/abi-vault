import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AccessProvider } from "@/components/auth/AccessProvider";
import { permissionsOf, type AppRole } from "@/features/auth/permissions";
import DashboardPage from "@/app/dashboard/page";
import type { DashboardSnapshot } from "@/hooks/use-dashboard-snapshot";

const hook = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ userId: "user", orgId: "class" }) }));
vi.mock("@/hooks/use-dashboard-snapshot", () => ({ useDashboardSnapshot: hook.read }));

const booking = { id: "demo-1", title: "Druckkosten", date: "2026-10-10", amountMinor: "-5500", category: "Druck", type: "expense", walletId: "cash", receiptMissing: true, receipt: true, reviewStatus: "Zu prüfen" };
function render(role: AppRole, snapshot: unknown, loading = false, error: string | null = null) {
  hook.read.mockReturnValue({ snapshot: snapshot as DashboardSnapshot, loading, error, retry() {} });
  return renderToStaticMarkup(<AccessProvider role={role} permissions={permissionsOf(role)} workspaces={[]}><DashboardPage /></AccessProvider>);
}
const base = { transactions: [], wallets: [], categories: [], goals: [], receiptCounts: { pending: 0, rejected: 0 } };

describe("dashboard entry", () => {
  it("counts a required expense with a pending upload only in review, not as absent (even with two pending files)", () => {
    const page = render("supervisor", { ...base, transactions: [booking], receiptCounts: { pending: 2, rejected: 0 } });
    expect(page).toContain('/dashboard/receipts?status=pending');
    expect(page).toMatch(/Belege prüfen<\/span><span[^>]*>2<\/span>/);
    expect(page).not.toContain('filter=receipt-absent');
    expect(page).not.toContain('status=rejected');
    expect(page).toContain('/dashboard/transactions?transaction=demo-1');
    expect(page).toContain('/dashboard/transactions?action=new');
    expect(page).toContain('/dashboard/receipts?action=upload');
  });
  it("separates required-but-absent and rejected files; optional expenses aren't missing", () => {
    const page = render("admin", { ...base, transactions: [
      { ...booking, id: "missing", receipt: false },
      { ...booking, id: "optional", receiptMissing: false, receipt: false },
      { ...booking, id: "rejected", reviewStatus: "Ungültig" },
    ], receiptCounts: { pending: 0, rejected: 1 } });
    expect(page).toMatch(/Pflichtbeleg fehlt<\/span><span[^>]*>1<\/span>/);
    expect(page).toContain("filter=receipt-absent");
    expect(page).toContain("status=rejected");
    expect(page).not.toContain("status=pending");
  });
  it("never offers operational checks to students", () => {
    const page = render("student", { ...base, transactions: [booking] });
    expect(page).toContain('?transaction=demo-1');
    for (const text of ["Zu erledigen", "Kassenprüfung", "receipt-absent", "status=pending", "?action=", "Zu prüfen"]) expect(page).not.toContain(text);
    expect(hook.read).toHaveBeenLastCalledWith("class:user:student");
  });
  it("does not render a zero balance or an all-clear until a snapshot is known", () => {
    for (const page of [render("student", null, true), render("student", null, false, "Laden fehlgeschlagen"), render("admin", null, true)]) {
      for (const text of ["0,00", "Keine offenen", "Noch keine Transaktionen", "Noch nie gezählt"]) expect(page).not.toContain(text);
    }
    const partial = render("admin", { ...base, receiptCounts: { pending: null, rejected: 0 } });
    expect(partial).toContain("Anzahl nicht verfügbar");
    expect(partial).not.toContain("Keine offenen Belegaufgaben");
    expect(render("admin", base)).toContain("Keine offenen Belegaufgaben");
  });
});
