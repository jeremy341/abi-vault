import { describe, expect, it } from "vitest";
import { templateIdSchema, templateSchema } from "./templates";

const email = {
  name: "Erste Kontaktaufnahme",
  kind: "email",
  subject: "Sponsoring für {{firma}}",
  body: "{{anrede}}, wir möchten Sie anfragen.",
};

describe("templateSchema", () => {
  it("accepts an e-mail template with a subject", () => {
    expect(templateSchema.safeParse(email).success).toBe(true);
  });

  it("accepts a letter without a subject", () => {
    expect(templateSchema.safeParse({ name: "Brief", kind: "letter", subject: "", body: "{{anrede}}, vielen Dank." }).success).toBe(true);
  });

  it("requires a subject for e-mail templates", () => {
    expect(templateSchema.safeParse({ ...email, subject: "   " }).success).toBe(false);
  });

  it("rejects blank or oversized content", () => {
    expect(templateSchema.safeParse({ ...email, name: " " }).success).toBe(false);
    expect(templateSchema.safeParse({ ...email, body: "\n " }).success).toBe(false);
    expect(templateSchema.safeParse({ ...email, body: "x".repeat(8001) }).success).toBe(false);
    expect(templateSchema.safeParse({ ...email, subject: "x".repeat(201) }).success).toBe(false);
  });

  it("rejects unknown fields and unsupported kinds", () => {
    expect(templateSchema.safeParse({ ...email, createdBy: "user-1" }).success).toBe(false);
    expect(templateSchema.safeParse({ ...email, kind: "sms" }).success).toBe(false);
  });
});

describe("templateIdSchema", () => {
  it("accepts a UUID and rejects an arbitrary identifier", () => {
    expect(templateIdSchema.safeParse("3f2b8c1e-5d44-4a8e-9f0a-1b2c3d4e5f60").success).toBe(true);
    expect(templateIdSchema.safeParse("template-1").success).toBe(false);
  });
});
