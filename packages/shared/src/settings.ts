import { z } from 'zod';

// Owner-selected presets (v2.1). The host cycles through each list by tapping its lobby button.
export const budgetPresets = [10, 20, 30, 40, 50] as const;
export const slotPresets = [3, 4, 5] as const;
export const timerPresets = [10, 15, 20, 30] as const;
export const roundPresets = [1, 2, 3, 4, 5] as const;

/** Game constants shared by the engine, server and app. */
export const rules = {
  /** Unbid lots the whole lobby may toss during one round. */
  sharedLotPassesPerRound: 3,
  /** Points for each vote a collection receives. */
  votePoints: 25,
  /** Voting only happens with at least this many players still in the game. */
  minVotingPlayers: 3,
  /** Points per leftover dollar at the end of a round. */
  moneyPoints: 1,
} as const;

export const lobbySettingsSchema = z.strictObject({
  budget: z.literal(budgetPresets),
  slots: z.literal(slotPresets),
  /** Seconds of inactivity after the latest accepted bid. */
  auctionSeconds: z.literal(timerPresets),
  rounds: z.literal(roundPresets),
  enabledPackSlugs: z
    .array(z.string().min(1))
    .min(1)
    .superRefine((slugs, context) => {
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
    auctionSeconds: 15,
    rounds: 1,
    enabledPackSlugs: ['sports', 'entertainment', 'food-drink'],
  };
}

/** The next value in a preset list, wrapping to the start. Unknown values start the cycle over. */
export function nextPreset<T>(presets: readonly T[], value: T): T {
  return presets[(presets.indexOf(value) + 1) % presets.length]!;
}
