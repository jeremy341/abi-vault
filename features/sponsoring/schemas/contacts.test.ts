import { describe, expect, it } from "vitest";
import { contactSchema, decidePrimaryContactMirror } from "./contacts";

const contact = (id: string, createdAt: string, isPrimary = false) => ({
  id,
  name: id,
  email: `${id}@example.de`,
  phone: `+49 30 ${id}`,
  createdAt,
  isPrimary,
});

describe("decidePrimaryContactMirror", () => {
  it("keeps the marked primary even when another contact is older", () => {
    expect(decidePrimaryContactMirror([
      contact("older", "2026-01-01T00:00:00.000Z"),
      contact("primary", "2026-02-01T00:00:00.000Z", true),
    ])).toEqual({
      primaryContactId: "primary",
      contactName: "primary",
      contactEmail: "primary@example.de",
      contactPhone: "+49 30 primary",
    });
  });

  it("promotes the oldest remaining contact, with an id tie-breaker", () => {
    expect(decidePrimaryContactMirror([
      contact("later", "2026-02-01T00:00:00.000Z"),
      contact("second", "2026-01-01T00:00:00.000Z"),
      contact("first", "2026-01-01T00:00:00.000Z"),
    ]).primaryContactId).toBe("first");
  });

  it("clears every mirrored field when no contacts remain", () => {
    expect(decidePrimaryContactMirror([])).toEqual({
      primaryContactId: null,
      contactName: "",
      contactEmail: "",
      contactPhone: "",
    });
  });
});

describe("contactSchema", () => {
  const input = {
    companyId: "3f2b8c1e-5d44-4a8e-9f0a-1b2c3d4e5f60",
    name: "  Ada Beispiel  ",
    role: "  Einkauf  ",
    email: "ada@example.de",
    phone: "+49 30 123456",
  };

  it("trims valid contact details", () => {
    expect(contactSchema.parse(input)).toMatchObject({ name: "Ada Beispiel", role: "Einkauf" });
  });

  it("requires a name and rejects malformed e-mail addresses", () => {
    expect(contactSchema.safeParse({ ...input, name: "  " }).success).toBe(false);
    expect(contactSchema.safeParse({ ...input, email: "keine-mail" }).success).toBe(false);
  });
});
