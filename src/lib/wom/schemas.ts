import { z } from "zod";

export const womGroupSummarySchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string().min(1),
  })
  .passthrough();

export const womGroupSearchSchema = z.array(womGroupSummarySchema);

export const womMembershipSchema = z
  .object({
    playerId: z.number().int().positive().optional(),
    role: z.string().min(1),
    player: z
      .object({
        id: z.number().int().positive(),
        username: z.string().min(1),
        displayName: z.string().min(1).nullable().optional(),
      })
      .passthrough(),
  })
  .passthrough();

export const womGroupDetailsSchema = womGroupSummarySchema.extend({
  memberships: z.array(womMembershipSchema),
});

export type WomGroupSummary = z.infer<typeof womGroupSummarySchema>;
export type WomGroupDetails = z.infer<typeof womGroupDetailsSchema>;
