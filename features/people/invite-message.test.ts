import { describe, expect, it } from "vitest";
import { buildInviteMessage, inviteLinkRule } from "./invite-message";

describe("inviteLinkRule", () => {
  it("states the real limits in a sentence", () => {
    expect(inviteLinkRule("supervisor")).toBe("Der Link gilt 30 Tage und für bis zu 30 Personen.");
    expect(inviteLinkRule("admin")).toBe("Der Link gilt 7 Tage und nur für eine Person.");
  });
});

describe("buildInviteMessage", () => {
  const url = "https://abi.example/join/abc123";

  it("is German, du-form and carries the link and the end date", () => {
    const text = buildInviteMessage({ role: "supervisor", url, expiresAt: "2026-12-31T10:00:00Z" });
    expect(text).toContain(url);
    expect(text).toContain("bis 31.12.2026");
    expect(text).toContain("Rolle „Finanzteam“");
    expect(text).toContain("Einnahmen und Ausgaben eintragen");
    expect(text).not.toMatch(/\bSie\b|Supervisor|Token/);
  });

  it("warns that an Admin link works once", () => {
    const text = buildInviteMessage({ role: "admin", url, expiresAt: "2026-12-10T10:00:00Z" });
    expect(text).toContain("Rolle „Admin“");
    expect(text).toContain("nur ein Mal");
  });
});
