import { z } from "zod";

export const cashCountConfirmationSchema = z.object({
  id: z.string().uuid(),
  note: z.string().trim().max(500).optional(),
}).strict();
