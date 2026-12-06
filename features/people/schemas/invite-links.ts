import { z } from "zod";

export const inviteLinkRoleSchema = z.object({
  role: z.enum(["admin", "supervisor"]),
});

export type InviteLinkRole = z.infer<typeof inviteLinkRoleSchema>["role"];

/** How long a link works and how many people may use it. The server and the invitation text both read this. */
export const INVITE_LINK_LIMITS = {
  supervisor: { days: 30, uses: 30 },
  admin: { days: 7, uses: 1 },
} as const satisfies Record<InviteLinkRole, { days: number; uses: number }>;
