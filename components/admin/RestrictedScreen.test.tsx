import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RestrictedScreen } from "./RestrictedScreen";

vi.mock("@clerk/nextjs", () => ({ SignOutButton: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/EntryBar", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

describe("restricted access", () => {
  it("shows when a timed lock ends and offers to check access again", () => {
    const html = renderToStaticMarkup(<RestrictedScreen
      restriction={{ kind: "locked", reason: "Eintrag wird geprüft.\nFrag das Finanzteam.", until: "2099-09-30T14:00:00Z" }}
      canSignOut={false}
    />);
    expect(html).toContain("Dein Zugang ist gesperrt");
    expect(html).toContain("30. September 2099");
    expect(html).toContain("16:00 Uhr");
    expect(html).toContain("Eintrag wird geprüft.\nFrag das Finanzteam.");
    expect(html).toContain("Zugang erneut prüfen");
    expect(html).not.toContain("Abmelden");
  });

  it("points a banned member to a class admin and omits the lock countdown", () => {
    const html = renderToStaticMarkup(<RestrictedScreen
      restriction={{ kind: "banned", reason: "Der Zugang wurde entzogen.", until: null }}
      canSignOut
    />);
    expect(html).toContain("Du wurdest gebannt");
    expect(html).toContain("Frag einen Admin deiner Klasse");
    expect(html).not.toContain("Gesperrt bis");
    expect(html).not.toContain("locked-hero");
    expect(html).toContain("Abmelden");
  });
});
