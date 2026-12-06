import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountMenuView } from "./AccountMenuView";

describe("account loading feedback", () => {
  it("keeps account loading visible and announced while Clerk initializes", () => {
    const markup = renderToStaticMarkup(<AccountMenuView
      placement="sidebar"
      state="loading"
      name=""
    />);

    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain("Konto wird geladen");
  });

  it("keeps the signed-out tablet trigger compact and named", () => {
    const markup = renderToStaticMarkup(<AccountMenuView
      placement="sidebar"
      state="signed-out"
      name=""
    />);

    expect(markup).toContain('aria-label="Anmelden"');
    expect(markup).toContain('class="av-account-label">Anmelden</span>');
  });
});

const clerkActions = {
  onProfile: () => undefined,
  otherSessions: [{ id: "second", label: "weiter@example.com" }],
  switchSession: async () => undefined,
  signOut: async () => undefined,
};

describe("account identity and actions", () => {
  it.each([["admin", "Admin"], ["supervisor", "Finanzteam"], ["student", "Mitglied"]] as const)(
    "uses the German label for %s in the sidebar and the rail tooltip", (role, label) => {
      const markup = renderToStaticMarkup(<AccountMenuView
        placement="sidebar" state="active" name="Lina Bach" role={role} workspace="Finanzen" clerkActions={clerkActions}
      />);
      expect(markup).toContain(`aria-label="Konto von Lina Bach, ${label}, Finanzen"`);
      expect(markup).toContain(`title="Konto von Lina Bach, ${label}, Finanzen"`);
      expect(markup).toContain('<span class="av-account-label">Lina Bach</span>');
      expect(markup).toContain(`>${label} · Finanzen</span>`);
      expect(markup).toContain('aria-hidden="true">LB</span>');
    },
  );

  it("keeps the local disclosure usable without Clerk actions", () => {
    const markup = renderToStaticMarkup(<AccountMenuView placement="sheet" state="local" name="Lokales Konto" role="admin" />);
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain('aria-controls=');
    expect(markup).toContain('aria-label="Lokales Konto, Admin"');
    expect(markup).toContain("Darstellung");
    expect(markup).toContain('role="switch"');
    expect(markup).toContain("Rundgang starten");
    expect(markup).toContain('href="/dashboard/help"');
    expect(markup).not.toContain("Profil und Sicherheit");
    expect(markup).not.toContain("Abmelden");
  });

  it("renders the Clerk identity, preferences, and account actions in order", () => {
    const markup = renderToStaticMarkup(<AccountMenuView
      placement="sheet" state="active" name="Lina Bach" email="lina@example.com" role="supervisor"
      imageUrl="https://img.clerk.com/example" clerkActions={clerkActions} privacy
    />);
    expect(markup).toContain('src="https://img.clerk.com/example"');
    expect(markup).toContain('role="switch" aria-checked="true"');
    expect(markup).toContain('aria-haspopup="dialog"');
    const order = ["lina@example.com", "Darstellung", "Hell", "Dunkel", "Beträge verbergen", "Rundgang starten", "Hilfe", "Profil und Sicherheit", "weiter@example.com", "Abmelden"];
    const positions = order.map((word) => markup.indexOf(word));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});
