import { z } from 'zod';

export const lobbySettingsSchema = z.strictObject({
  budget: z.number().int().min(1).max(1000),
  slots: z.number().int().min(3).max(10),
  turnSeconds: z.literal([5, 10, 15, 30, 60]).nullable(),
  rounds: z.literal([1, 2, 3]),
  votingEnabled: z.boolean(),
  enabledPackSlugs: z.array(z.string().min(1)).superRefine((slugs, context) => {
    if (new Set(slugs).size !== slugs.length) {
      context.addIssue({ code: 'custom', message: 'Theme packs must be distinct' });
    }
  }),
});

export type LobbySettings = z.infer<typeof lobbySettingsSchema>;

export function createDefaultLobbySettings(): LobbySettings {
  return {
    budget: 50,
    slots: 5,
    turnSeconds: 15,
    rounds: 1,
    votingEnabled: true,
    enabledPackSlugs: ['sports', 'entertainment', 'food-drink'],
  };
}
