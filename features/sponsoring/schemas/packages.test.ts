import { describe, expect, it } from "vitest";
import { archivePackageSchema, createDefaultPackagesSchema, movePackageSchema, sponsorPackageSchema } from "./packages";

const validPackage = {
  name: " Gold ",
  amountMinor: 100_000,
  benefits: "Logo in der Abizeitung",
};

describe("sponsorPackageSchema", () => {
  it("trims the name and accepts zero amounts", () => {
    expect(sponsorPackageSchema.parse(validPackage).name).toBe("Gold");
    expect(sponsorPackageSchema.safeParse({ ...validPackage, amountMinor: 0 }).success).toBe(true);
  });

  it("rejects invalid names, amounts, and long benefits", () => {
    expect(sponsorPackageSchema.safeParse({ ...validPackage, name: "  " }).success).toBe(false);
    expect(sponsorPackageSchema.safeParse({ ...validPackage, name: "x".repeat(81) }).success).toBe(false);
    expect(sponsorPackageSchema.safeParse({ ...validPackage, amountMinor: -1 }).success).toBe(false);
    expect(sponsorPackageSchema.safeParse({ ...validPackage, amountMinor: 1.5 }).success).toBe(false);
    expect(sponsorPackageSchema.safeParse({ ...validPackage, benefits: "x".repeat(1001) }).success).toBe(false);
  });

  it("rejects fields outside the package contract", () => {
    expect(sponsorPackageSchema.safeParse({ ...validPackage, sortOrder: 0 }).success).toBe(false);
  });
});

describe("package action schemas", () => {
  const id = "3f2b8c1e-5d44-4a8e-9f0a-1b2c3d4e5f60";

  it("requires a UUID and a known move direction", () => {
    expect(archivePackageSchema.safeParse({ id }).success).toBe(true);
    expect(archivePackageSchema.safeParse({ id, extra: true }).success).toBe(false);
    expect(movePackageSchema.safeParse({ id, direction: "up" }).success).toBe(true);
    expect(movePackageSchema.safeParse({ id, direction: "first" }).success).toBe(false);
  });

  it("accepts only the empty request for default packages", () => {
    expect(createDefaultPackagesSchema.safeParse({}).success).toBe(true);
    expect(createDefaultPackagesSchema.safeParse({ name: "Gold" }).success).toBe(false);
  });
});
