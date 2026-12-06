import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccessProvider } from "@/components/auth/AccessProvider";
import { permissionsForAccess } from "@/features/auth/permissions";
import { tourSteps } from "@/features/onboarding/tour";
import OnboardingTour from "./OnboardingTour";
import TourPicture from "./TourPicture";

describe("the tour on the server", () => {
  it("renders nothing, so the first markup in the browser always matches", () => {
    const markup = renderToStaticMarkup(
      <AccessProvider role="admin" permissions={permissionsForAccess("admin", false)} workspaces={[{ key: "finance", name: "Finanzen", role: "admin" }]}>
        <OnboardingTour showReimbursements={false} />
      </AccessProvider>,
    );
    expect(markup).toBe("");
  });

  it("renders nothing without access too", () => {
    expect(renderToStaticMarkup(<OnboardingTour showReimbursements={false} />)).toBe("");
  });
});

describe("the pictures", () => {
  it("draws every step of every tour, hidden from screen readers and without an amount", () => {
    for (const role of ["admin", "supervisor", "student"] as const) {
      const allowed = new Set(permissionsForAccess(role, false));
      const steps = tourSteps({ role, can: (permission) => (allowed as Set<string>).has(permission) || permission.startsWith("sponsoring:view"), workspaces: [{ key: "finance" }, { key: "sponsoring" }], visibleSectionLabels: ["Übersicht", "Buchungen"] });
      for (const step of steps) {
        const markup = renderToStaticMarkup(<TourPicture spec={step.picture} />);
        expect(markup, `${role}/${step.id}`).toContain('aria-hidden="true"');
        expect(markup, `${role}/${step.id}`).not.toMatch(/\d+[.,]\d{2}\s*€|€/);
      }
    }
  });

  it("marks example content as an example", () => {
    expect(renderToStaticMarkup(<TourPicture spec={{ kind: "booking" }} />)).toContain("Beispiel");
    expect(renderToStaticMarkup(<TourPicture spec={{ kind: "goals" }} />)).toContain("Beispiel");
  });

  it("shows a student's locked pages only when there are some", () => {
    expect(renderToStaticMarkup(<TourPicture spec={{ kind: "view", visible: ["Buchungen"], hidden: ["Belege", "Kassen"] }} />)).toContain("Nur fürs Finanzteam");
    expect(renderToStaticMarkup(<TourPicture spec={{ kind: "view", visible: ["Buchungen"], hidden: [] }} />)).not.toContain("Nur fürs Finanzteam");
  });

  it("marks the reached Sponsoring levels and the one the person has", () => {
    const markup = renderToStaticMarkup(<TourPicture spec={{ kind: "sponsoring", level: "member" }} />);
    expect(markup.match(/data-reached/g)).toHaveLength(2);
    expect(markup.match(/data-here/g)).toHaveLength(1);
  });
});
