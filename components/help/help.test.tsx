import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccessProvider } from "@/components/auth/AccessProvider";
import { permissionsOf, type AppRole } from "@/features/auth/permissions";
import { HELP_TOPICS } from "@/features/help/content";
import { HelpHint } from "./HelpHint";
import { HelpPage } from "./HelpPage";

function page(role: AppRole, workspaces: Array<{ key: "finance" | "sponsoring"; name: string; role: string }> = [{ key: "finance", name: "Finanzen", role }]) {
  return renderToStaticMarkup(
    <AccessProvider role={role} permissions={permissionsOf(role)} workspaces={workspaces}>
      <HelpPage />
    </AccessProvider>,
  );
}

const headings = (markup: string) => [...markup.matchAll(/<span class="ui-row-title">([^<]*)<\/span>/g)].map((match) => match[1].replace(/&#x27;|&amp;/g, ""));

describe("HelpPage", () => {
  it("shows an administrator every topic, with one heading and one search field", () => {
    const markup = page("admin");
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup).toContain('aria-label="Hilfe durchsuchen"');
    expect(markup).toContain("Monat abschließen");
    expect(headings(markup)).toHaveLength(HELP_TOPICS.length);
  });

  it("leaves out what a student cannot do", () => {
    const markup = page("student");
    const titles = headings(markup).join("|");
    expect(titles).not.toContain("Monat abschließen");
    expect(titles).not.toContain("Kasse zählen");
    expect(titles).not.toContain("Belege: warum und wie");
    expect(titles).toContain("Wer darf was?");
    /* No link to a page a student cannot open. */
    for (const href of ["/dashboard/funds", "/dashboard/receipts", "/dashboard/periods", "/dashboard/admin", "/dashboard/people", "/dashboard/w/sponsoring"]) {
      expect(markup).not.toContain(`href="${href}"`);
    }
    expect(markup).toContain('href="/dashboard/goals"');
  });

  it("offers a Sponsoring member the Sponsoring pages", () => {
    const markup = renderToStaticMarkup(
      <AccessProvider role="student" permissions={[...permissionsOf("student"), "sponsoring:view"]} workspaces={[{ key: "finance", name: "Finanzen", role: "student" }, { key: "sponsoring", name: "Sponsoring", role: "member" }]}>
        <HelpPage />
      </AccessProvider>,
    );
    expect(markup).toContain('href="/dashboard/w/sponsoring"');
  });

  it("renders topics closed on the server so the browser's first render matches", () => {
    const markup = page("admin");
    expect(markup.match(/aria-expanded="true"/g)).toBeNull();
    expect(markup.match(/aria-expanded="false"/g)).toHaveLength(HELP_TOPICS.length);
    expect(markup).toContain('id="belege"');
  });
});

describe("HelpHint", () => {
  it("is a button with a name that says what it explains", () => {
    const markup = renderToStaticMarkup(<HelpHint topic="belege" />);
    expect(markup).toContain('aria-label="Hilfe: Belege: warum und wie"');
    expect(markup).toContain("<button");
    expect(markup).toContain('type="button"');
  });

  it("takes a custom name", () => {
    expect(renderToStaticMarkup(<HelpHint topic="kasse-zaehlen" label="Was ist ein Kassensturz?" />)).toContain('aria-label="Was ist ein Kassensturz?"');
  });

  it("renders nothing for an unknown topic", () => {
    expect(renderToStaticMarkup(<HelpHint topic="gibt-es-nicht" />)).toBe("");
  });
});
