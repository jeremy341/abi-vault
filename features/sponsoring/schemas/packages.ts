import { z } from "zod";

export const sponsorPackageSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(80),
  amountMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  benefits: z.string().max(1000),
}).strict();

export const archivePackageSchema = z.object({
  id: z.string().uuid(),
}).strict();

export const movePackageSchema = z.object({
  id: z.string().uuid(),
  direction: z.enum(["up", "down"]),
}).strict();

export const createDefaultPackagesSchema = z.object({}).strict();

export type SponsorPackageInput = z.input<typeof sponsorPackageSchema>;
