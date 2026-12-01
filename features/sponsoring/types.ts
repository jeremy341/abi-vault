import type { ActivityKind, SponsorStatus } from "@/features/sponsoring/schemas/sponsoring";
import type { SponsorBooking, SponsorLedgerAccess } from "@/features/sponsoring/schemas/actual-bookings";
import type { WorkspaceRole } from "@/features/workspaces/registry";

export type SponsorCompany = {
  id: string;
  name: string;
  branch: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  status: SponsorStatus;
  ownerId: string | null;
  ownerName: string | null;
  askedMinor: number | null;
  pledgedMinor: number | null;
  nextStep: string;
  nextStepOn: string;
  notes: string;
  packageId: string | null;
  packageName: string | null;
  /** The pledge, what was reported and the booking in Finanzen it is linked to. */
  booking: SponsorBooking | null;
  updatedAt: string;
  lastContactOn: string | null;
  activityCount: number;
};

export type SponsorActivity = {
  id: string;
  companyId: string;
  companyName: string;
  kind: ActivityKind;
  occurredOn: string;
  summary: string;
  authorId: string;
  authorName: string;
  canDelete: boolean;
};

export type SponsorPackage = {
  id: string;
  name: string;
  amountMinor: number;
  benefits: string;
  sortOrder: number;
  archivedAt: string | null;
};

export type SponsorTeamMember = {
  id: string;
  name: string;
  email: string;
  /** Admins of the class lead every workspace without being listed in it. */
  role: WorkspaceRole;
  viaAdmin: boolean;
  isSelf: boolean;
};

export type SponsoringData = {
  /** The signed-in person, so screens can offer "Meine". */
  viewerId: string;
  companies: SponsorCompany[];
  activities: SponsorActivity[];
  packages: SponsorPackage[];
  ledgerAccess: SponsorLedgerAccess;
};

export type SponsoringTeamData = {
  team: SponsorTeamMember[];
  candidates: { id: string; name: string; email: string }[];
  canManage: boolean;
};
