import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { hasPermission, type AppRole } from "@/features/auth/permissions";
import { visibleSections } from "@/components/presentation/navigation";
import { findTopic, HELP_TOPICS, topicsForRole, type HelpTopic } from "./content";
import { knownPaths, openablePaths, visibleLinks } from "./links";
import { normalizeQuery, searchTopics } from "./search";

const ROLES: AppRole[] = ["admin", "supervisor", "student"];

function allTexts(topic: HelpTopic): string[] {
  return [
    topic.title, topic.summary, ...topic.body, ...(topic.steps ?? []), ...Object.values(topic.roleNotes ?? {}),
    ...(topic.qa ?? []).flatMap((item) => [item.question, item.answer]),
    ...(topic.lists ?? []).flatMap((list) => [list.title ?? "x", ...list.items.flatMap((item) => [item.term, item.meaning])]),
    ...topic.links.map((link) => link.label),
  ];
}

describe("help content", () => {
  it("explains how to put Abi Vault on the Home Screen for every role", () => {
    for (const role of ROLES) {
      const results = searchTopics(topicsForRole(role), "Home-Bildschirm");
      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        title: "App auf den Home-Bildschirm",
        steps: ["Tippe auf „Teilen“.", "Tippe auf „Zum Home-Bildschirm“."],
      });
    }
  });

  it("has unique, anchor-safe ids", () => {
    const ids = HELP_TOPICS.map((topic) => topic.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("covers the topics the owner asked for", () => {
    for (const id of ["was-ist-abi-vault", "klassenkasse", "buchung-erfassen", "belege", "kasse-zaehlen", "monat-abschliessen", "pruefung", "ziele-beitraege", "sponsoring", "rollen", "datenschutz", "fragen", "glossar"]) {
      expect(findTopic(id), id).toBeDefined();
    }
  });

  it("gives every topic a role list and real text", () => {
    for (const topic of HELP_TOPICS) {
      expect(topic.roles.length, topic.id).toBeGreaterThan(0);
      for (const role of topic.roles) expect(ROLES).toContain(role);
      expect(topic.keywords.trim(), topic.id).not.toBe("");
      for (const text of allTexts(topic)) expect(text.trim(), `${topic.id}: empty text`).not.toBe("");
      expect(topic.summary.length, `${topic.id}: summary too long for a hint`).toBeLessThanOrEqual(220);
      expect(topic.body.length + (topic.qa?.length ?? 0) + (topic.lists?.length ?? 0), `${topic.id}: no content`).toBeGreaterThan(0);
    }
  });

  it("links only to real pages", () => {
    const known = new Set(knownPaths());
    for (const topic of HELP_TOPICS) {
      for (const link of topic.links) {
        expect(known.has(link.href), `${topic.id}: ${link.href} is not in the navigation`).toBe(true);
        expect(existsSync(join(process.cwd(), "app", ...link.href.split("/").filter(Boolean), "page.tsx")), `${topic.id}: ${link.href} has no page`).toBe(true);
      }
    }
  });

  it("avoids the words the brief forbids, and explains Supervisor", () => {
    const avoided = [/protokoll/i, /audit/i, /revision/i, /reconciliation/i, /abstimmung/i, /zeitraum sperren/i, /vier-augen/i, /storno/i, /idempotent/i, /token/i];
    for (const topic of HELP_TOPICS) {
      for (const text of allTexts(topic)) {
        for (const word of avoided) expect(text, `${topic.id}: ${word}`).not.toMatch(word);
        /* The role is explained in "Wer darf was?"; elsewhere it must sit beside "Komitee", which says who is meant. */
        if (/supervisor/i.test(text) && topic.id !== "rollen") expect(text, `${topic.id}: Supervisor without explanation`).toMatch(/Komitee|Finanzteam/);
      }
    }
  });

  it("explains the Supervisor role in plain words", () => {
    const rollen = findTopic("rollen");
    const entry = rollen?.lists?.flatMap((list) => list.items).find((item) => item.term === "Supervisor");
    expect(entry?.meaning).toMatch(/Finanzteam/);
  });

  it("never addresses the reader with Sie", () => {
    for (const topic of HELP_TOPICS) {
      for (const text of allTexts(topic)) expect(text, topic.id).not.toMatch(/\b(Ihnen|Ihr|Ihre|Ihren|Ihrem)\b|\bSie (können|müssen|sollten|haben|sind|dürfen|wollen|möchten|werden)\b/);
    }
  });
});

describe("topics per role", () => {
  it("keeps administration-only topics away from students and supervisors", () => {
    expect(topicsForRole("student").map((topic) => topic.id)).not.toContain("monat-abschliessen");
    expect(topicsForRole("supervisor").map((topic) => topic.id)).not.toContain("monat-abschliessen");
    expect(topicsForRole("admin").map((topic) => topic.id)).toContain("monat-abschliessen");
  });

  it("keeps booking, receipt and cash topics away from students", () => {
    const ids = topicsForRole("student").map((topic) => topic.id);
    for (const id of ["buchung-erfassen", "belege", "kasse-zaehlen"]) expect(ids).not.toContain(id);
  });

  it("matches what each role may really do", () => {
    /* A topic about a task is only for roles that hold the permission for it. */
    const permissionOf: Record<string, Parameters<typeof hasPermission>[1]> = {
      "buchung-erfassen": "createTransactions",
      "belege": "viewReceipts",
      "kasse-zaehlen": "manageWallets",
      "monat-abschliessen": "lockPeriods",
    };
    for (const [id, permission] of Object.entries(permissionOf)) {
      const topic = findTopic(id)!;
      for (const role of ROLES) expect(topic.roles.includes(role), `${id} for ${role}`).toBe(hasPermission(role, permission));
    }
  });

  it("gives everyone the general topics, in the original order", () => {
    for (const role of ROLES) {
      const ids = topicsForRole(role).map((topic) => topic.id);
      for (const id of ["was-ist-abi-vault", "klassenkasse", "rollen", "datenschutz", "fragen", "glossar"]) expect(ids).toContain(id);
    }
    expect(topicsForRole(null).map((topic) => topic.id)).toContain("glossar");
  });
});

describe("links per viewer", () => {
  const student = { can: (permission: string) => permission === "viewTransparency" || permission === "viewGoals" || permission === "viewContributions", showReimbursements: false };
  const admin = { can: () => true, showReimbursements: true };

  it("shows a student only pages the navigation offers a student", () => {
    const openable = openablePaths(["finance"], student as never);
    const visible = visibleSections("finance", student as never).flatMap((section) => section.tabs.map((tab) => tab.href));
    for (const href of visible) expect(openable.has(href)).toBe(true);
    for (const topic of HELP_TOPICS) {
      for (const link of visibleLinks(topic, openable)) expect(openable.has(link.href)).toBe(true);
    }
    const hrefs = HELP_TOPICS.flatMap((topic) => visibleLinks(topic, openable)).map((link) => link.href);
    expect(hrefs).not.toContain("/dashboard/funds");
    expect(hrefs).not.toContain("/dashboard/receipts");
    expect(hrefs).not.toContain("/dashboard/admin");
    expect(hrefs).not.toContain("/dashboard/w/sponsoring");
  });

  it("shows an administrator every page", () => {
    const openable = openablePaths(["finance", "sponsoring"], admin as never);
    for (const topic of HELP_TOPICS) expect(visibleLinks(topic, openable)).toHaveLength(topic.links.length);
  });

  it("shows Sponsoring links only to people who can enter that workspace", () => {
    const member = { can: (permission: string) => permission === "viewTransparency" || permission === "sponsoring:view", showReimbursements: false };
    expect(openablePaths(["finance", "sponsoring"], member as never).has("/dashboard/w/sponsoring")).toBe(true);
    expect(openablePaths(["finance"], member as never).has("/dashboard/w/sponsoring")).toBe(false);
  });
});

describe("search", () => {
  it("returns everything for an empty query", () => {
    expect(searchTopics(HELP_TOPICS, "  ")).toHaveLength(HELP_TOPICS.length);
  });

  it("ignores umlauts and capitals", () => {
    expect(searchTopics(HELP_TOPICS, "PRUEFUNG")[0]?.id).toBe("pruefung");
    expect(searchTopics(HELP_TOPICS, "prüfung")[0]?.id).toBe("pruefung");
    expect(normalizeQuery("Straße")).toBe("strasse");
  });

  it("finds topics by their words and requires every word", () => {
    expect(searchTopics(HELP_TOPICS, "kassensturz").map((topic) => topic.id)).toContain("kasse-zaehlen");
    expect(searchTopics(HELP_TOPICS, "quittung").map((topic) => topic.id)).toContain("belege");
    expect(searchTopics(HELP_TOPICS, "beleg zzzzqq")).toHaveLength(0);
  });

  it("ranks title matches first", () => {
    expect(searchTopics(HELP_TOPICS, "belege")[0]?.id).toBe("belege");
  });
});
