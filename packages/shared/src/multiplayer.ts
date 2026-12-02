import { z } from 'zod';
import { lobbySettingsSchema } from './settings.ts';

export const avatarIds = Array.from({ length: 24 }, (_, i) => `avatar-${i + 1}`);
const identity = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[^\p{Cc}\p{Cf}]+$/u),
  avatarId: z.string().refine((id) => avatarIds.includes(id)),
});
const empty = z.strictObject({});
export const payloads = {
  'lobby:create': identity,
  'lobby:join': identity.extend({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{4}$/),
  }),
  'lobby:updateSettings': lobbySettingsSchema,
  'lobby:kick': z.strictObject({ targetPlayerId: z.uuid() }),
  'lobby:leave': empty,
  'game:start': empty,
  // Amount 0 is only valid for a player with $0 claiming an unbid lot; the engine enforces that.
  'auction:bid': z.strictObject({ amount: z.number().int().nonnegative() }),
  'auction:dropOut': empty,
  'state:sync': empty,
  'session:resume': empty,
  'vote:submit': z.strictObject({ targetPlayerId: z.uuid() }),
  'voting:open': empty,
  'round:reveal': empty,
  'round:start': empty,
  'game:rematch': empty,
} as const;

export type Command = keyof typeof payloads;
export const envelopeSchema = z.strictObject({
  actionId: z.uuid(),
  lobbyId: z.uuid().optional(),
  gameId: z.uuid().optional(),
  roundId: z.uuid().optional(),
  auctionId: z.uuid().optional(),
  revision: z.number().int().nonnegative().optional(),
  payload: z.unknown(),
});
export type Envelope = z.infer<typeof envelopeSchema>;
export const ackSchema = z.strictObject({
  ok: z.boolean(),
  actionId: z.string(),
  revision: z.number().int().nonnegative(),
  lobbyId: z.uuid().optional(),
  playerId: z.uuid().optional(),
  errorCode: z.string().optional(),
});
export type Ack = z.infer<typeof ackSchema>;
export const removedSchema = z.strictObject({ lobbyId: z.uuid() });
export const readySchema = z.strictObject({
  memberships: z.array(removedSchema.extend({ playerId: z.uuid() })),
  forfeitedLobbyIds: z.array(z.uuid()),
});
const status = z.enum(['connected', 'disconnected', 'departed']);
const purchase = z.strictObject({
  auctionId: z.uuid(),
  itemName: z.string(),
  price: z.number().int(),
  // Null for a tossed lot: every player passed, so nobody receives the item.
  winnerId: z.uuid().nullable(),
  reason: z.string(),
});
export const snapshotSchema = z.strictObject({
  revision: z.number().int(),
  serverTime: z.number(),
  phase: z.enum([
    'LOBBY',
    'CATEGORY_REVEAL',
    'LOT_COUNTDOWN',
    'AUCTION_ACTIVE',
    'AUCTION_RESOLVED',
    'SHOWCASE',
    'VOTING',
    'ROUND_RESULTS',
    'GAME_RESULTS',
    'ABANDONED',
  ]),
  lobby: z.strictObject({ id: z.uuid(), code: z.string(), hostId: z.uuid().nullable() }),
  gameId: z.uuid().nullable(),
  roundId: z.uuid().nullable(),
  roundIndex: z.number().int().nullable(),
  categoryName: z.string().nullable(),
  categoryDescription: z.string().nullish(),
  settings: lobbySettingsSchema,
  players: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      avatarId: z.string(),
      status,
      seat: z.number().int(),
      balance: z.number().int().nullable(),
      collection: z.array(purchase),
    }),
  ),
  auction: z
    .strictObject({
      id: z.uuid(),
      itemName: z.string(),
      highBid: z.number().int(),
      /** Player holding the highest accepted bid; this is not a turn or leader role. */
      highestBidderId: z.uuid().nullable(),
      bidSequence: z.number().int().nonnegative(),
      deadline: z.number().nullable(),
      /** Players permanently out of this lot. */
      droppedOutIds: z.array(z.uuid()),
    })
    .nullable(),
  /** Shared unbid-lot passes left in this round; null outside a round. */
  lotPassesRemaining: z.number().int().min(0).nullable(),
  history: z.array(purchase),
  voting: z
    .strictObject({
      submittedCount: z.number().int(),
      requiredCount: z.number().int(),
      mySubmitted: z.boolean(),
    })
    .nullable(),
  revealedResults: z
    .strictObject({
      players: z.array(
        z.strictObject({
          playerId: z.uuid(),
          base: z.number().int(),
          votes: z.number().int(),
          bonus: z.number().int(),
          /** Leftover dollars counted toward the score. */
          money: z.number().int(),
          score: z.number().int(),
          rank: z.number().int().nullable(),
          total: z.number().int(),
          overallRank: z.number().int().nullable(),
          items: z.array(z.strictObject({ name: z.string(), rating: z.number().int() })),
        }),
      ),
    })
    .nullable(),
});
export type PublicSnapshot = z.infer<typeof snapshotSchema>;

/** Public theme-pack list for the lobby picker: names only, never items or ratings. */
export const catalogSchema = z.strictObject({
  packs: z.array(
    z.strictObject({
      slug: z.string(),
      name: z.string(),
      /** True for a paid expansion; the host needs the entitlement to start with it. */
      paid: z.boolean(),
      categories: z.array(z.string()),
    }),
  ),
});
export type Catalog = z.infer<typeof catalogSchema>;
