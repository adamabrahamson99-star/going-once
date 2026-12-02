import { rules } from '@going-once/shared';
import { z } from 'zod';

// Round settings are checked structurally; lobby presets are enforced where settings are edited.
const roundSettings = z.strictObject({
  budget: z.number().int().min(1).max(1000),
  slots: z.number().int().min(1).max(10),
  auctionSeconds: z.literal([10, 15, 20, 30]),
});

const roundInput = z.strictObject({
  roundId: z.string().min(1),
  settings: roundSettings,
  seatIds: z.array(z.string().min(1)).min(2).max(8),
  // The queue holds one item per slot plus the lobby's three possible tossed lots.
  items: z.array(z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    rating: z.number().int().min(0).max(100),
  })).max(83),
}).superRefine(({ seatIds, items, settings }, ctx) => {
  if (new Set(seatIds).size !== seatIds.length) {
    ctx.addIssue({ code: 'custom', message: 'Seat IDs must be distinct' });
  }
  if (items.length < seatIds.length * settings.slots || new Set(items.map(item => item.id)).size !== items.length) {
    ctx.addIssue({ code: 'custom', message: 'The round needs at least one distinct item per slot' });
  }
});

/** One item per collection slot, plus three possible lobby-wide passes. */
export function queueSize(seats: number, slots: number) {
  return seats * slots + rules.sharedLotPassesPerRound;
}

export type RoundInput = z.input<typeof roundInput>;
type Presence = 'connected' | 'disconnected' | 'departed';

type Lot = {
  highBid: number;
  highestBidderId: string | null;
  /** Players permanently out of this lot. */
  droppedOut: string[];
  /** Increments after every accepted bid and guards reset inactivity timers. */
  bidSequence: number;
};

type Stage =
  | { phase: 'CATEGORY_REVEAL' | 'AUCTION_RESOLVED'; deadline: number }
  | (Lot & { phase: 'LOT_COUNTDOWN'; deadline: number })
  | (Lot & { phase: 'AUCTION_ACTIVE'; deadline: number | null })
  | { phase: 'SHOWCASE' | 'ABANDONED'; deadline: null };

// One entry per presented lot, in queue order, so entry i always describes items[i].
export type Award = {
  itemId: string;
  /** Null when every eligible player dropped out before the first bid. */
  winnerId: string | null;
  price: number;
  // Legacy reasons remain readable in rounds completed before this mechanics revision.
  reason: 'winning-bid' | 'zero-balance' | 'highest-balance' | 'tossed';
};

// Private server snapshot. The queue includes unrevealed item ratings.
export type Round = {
  roundId: string;
  settings: RoundInput['settings'];
  items: RoundInput['items'];
  seats: { id: string; balance: number; presence: Presence }[];
  revision: number;
  stage: Stage;
  awards: Award[];
  /** Missing only on legacy snapshots, which had per-player passes. */
  sharedLotPassesUsed?: number;
};

export const auctionTiming = {
  categoryRevealMs: 3500,
  lotCountdownMs: 3000,
  settlementMs: 1000,
} as const;

export function startRound(input: RoundInput, now: number): Round {
  const { roundId, settings, seatIds, items } = roundInput.parse(input);
  return {
    roundId,
    settings,
    items,
    revision: 0,
    seats: seatIds.map(id => ({ id, balance: settings.budget, presence: 'connected' })),
    stage: { phase: 'CATEGORY_REVEAL', deadline: now + auctionTiming.categoryRevealMs },
    awards: [],
    sharedLotPassesUsed: 0,
  };
}

type Seat = Round['seats'][number];

export function sharedLotPassesUsed(state: Round): number {
  return state.sharedLotPassesUsed ?? 0;
}

export function sharedLotPassesRemaining(state: Round): number {
  return Math.max(0, rules.sharedLotPassesPerRound - sharedLotPassesUsed(state));
}

function hasRoom(state: Round, seat: Seat): boolean {
  return state.awards.filter(award => award.winnerId === seat.id).length < state.settings.slots;
}

/** Seats that can still receive items. Departed seats stop receiving new items. */
function inPlay(state: Round, seat: Seat): boolean {
  return seat.presence !== 'departed' && hasRoom(state, seat);
}

/** The round ends when everyone still playing has a full collection, or the bounded queue runs out. */
export function roundComplete(state: Round): boolean {
  return state.awards.length >= state.items.length || !state.seats.some(seat => inPlay(state, seat));
}

function freshLot(): Lot {
  return { highBid: 0, highestBidderId: null, droppedOut: [], bidSequence: 0 };
}

function beginLotCountdown(state: Round, now: number): void {
  state.stage = { phase: 'LOT_COUNTDOWN', ...freshLot(), deadline: now + auctionTiming.lotCountdownMs };
}

function settleLot(state: Round, lot: Lot, now: number): void {
  const item = state.items[state.awards.length]!;
  const winner = state.seats.find(seat => seat.id === lot.highestBidderId);
  if (winner) {
    winner.balance -= lot.highBid;
    state.awards.push({
      itemId: item.id,
      winnerId: winner.id,
      price: lot.highBid,
      reason: lot.highBid === 0 ? 'zero-balance' : 'winning-bid',
    });
  } else {
    state.awards.push({ itemId: item.id, winnerId: null, price: 0, reason: 'tossed' });
  }
  state.stage = { phase: 'AUCTION_RESOLVED', deadline: now + auctionTiming.settlementMs };
}

type ErrorCode =
  | 'INVALID_PHASE'
  | 'STALE_ACTION'
  | 'INVALID_BID'
  | 'INSUFFICIENT_FUNDS'
  | 'UNAUTHORIZED'
  | 'DROPPED_OUT'
  | 'NO_LOT_PASSES';
export type Transition = { ok: true; state: Round } | { ok: false; error: ErrorCode };

function nextRevision(state: Round): Round {
  const next = structuredClone(state);
  next.revision += 1;
  return next;
}

const playerCommand = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('bid'), amount: z.number().int().nonnegative() }),
  z.strictObject({ kind: z.literal('dropOut') }),
]);

/**
 * Applies one serialized player action. There is no active seat: every connected, eligible player
 * who has not dropped out may act. An accepted bid starts or resets the shared inactivity deadline.
 */
export function playAuction(state: Round, actorId: string, input: unknown, now: number): Transition {
  const command = playerCommand.safeParse(input);
  if (!command.success) return { ok: false, error: 'INVALID_BID' };
  const seat = state.seats.find(player => player.id === actorId);
  if (!seat || seat.presence !== 'connected' || !inPlay(state, seat)) return { ok: false, error: 'UNAUTHORIZED' };
  const live = state.stage;
  if (live.phase !== 'AUCTION_ACTIVE') return { ok: false, error: 'INVALID_PHASE' };
  if (live.deadline !== null && now >= live.deadline) return { ok: false, error: 'STALE_ACTION' };
  if (live.droppedOut.includes(actorId)) return { ok: false, error: 'DROPPED_OUT' };

  const next = nextRevision(state);
  if (command.data.kind === 'bid') {
    const amount = command.data.amount;
    const claim = amount === 0 && seat.balance === 0 && live.highestBidderId === null;
    if (actorId === live.highestBidderId || (!claim && amount <= live.highBid)) {
      return { ok: false, error: 'INVALID_BID' };
    }
    if (amount > seat.balance) return { ok: false, error: 'INSUFFICIENT_FUNDS' };
    next.stage = {
      phase: 'AUCTION_ACTIVE',
      highBid: amount,
      highestBidderId: actorId,
      droppedOut: [...live.droppedOut],
      bidSequence: live.bidSequence + 1,
      deadline: now + next.settings.auctionSeconds * 1000,
    };
    return { ok: true, state: next };
  }

  const droppedOut = [...live.droppedOut, actorId];
  const allOut = next.seats.filter(seatInRound => inPlay(next, seatInRound)).every(s => droppedOut.includes(s.id));
  if (live.highestBidderId === null && allOut) {
    if (sharedLotPassesRemaining(next) === 0) return { ok: false, error: 'NO_LOT_PASSES' };
    next.sharedLotPassesUsed = sharedLotPassesUsed(next) + 1;
    settleLot(next, { ...live, droppedOut }, now);
  } else {
    next.stage = { ...live, droppedOut };
  }
  return { ok: true, state: next };
}

export type TimerKey = {
  roundId: string;
  revision: number;
  phase: Stage['phase'];
  bidSequence: number | null;
};

export function timerKey(state: Round): TimerKey {
  return {
    roundId: state.roundId,
    revision: state.revision,
    phase: state.stage.phase,
    bidSequence:
      state.stage.phase === 'LOT_COUNTDOWN' || state.stage.phase === 'AUCTION_ACTIVE'
        ? state.stage.bidSequence
        : null,
  };
}

// A due event advances one persisted phase. Scheduler retries with an obsolete key are harmless.
export function expireDeadline(state: Round, key: TimerKey, now: number): Transition {
  const expected = timerKey(state);
  const stage = state.stage;
  if (
    key.roundId !== expected.roundId ||
    key.revision !== expected.revision ||
    key.phase !== expected.phase ||
    key.bidSequence !== expected.bidSequence ||
    stage.deadline === null ||
    now < stage.deadline
  ) {
    return { ok: false, error: 'STALE_ACTION' };
  }

  const next = nextRevision(state);
  switch (stage.phase) {
    case 'CATEGORY_REVEAL':
      beginLotCountdown(next, now);
      break;
    case 'LOT_COUNTDOWN':
      next.stage = { ...stage, phase: 'AUCTION_ACTIVE', deadline: null };
      break;
    case 'AUCTION_ACTIVE':
      // AUCTION_ACTIVE only has a deadline after at least one accepted bid.
      settleLot(next, stage, now);
      break;
    case 'AUCTION_RESOLVED':
      if (roundComplete(state)) next.stage = { phase: 'SHOWCASE', deadline: null };
      else beginLotCountdown(next, now);
      break;
  }
  return { ok: true, state: next };
}

/**
 * Updates presence without creating player turns or artificial timeout bids. Accepted bids remain
 * binding. If a departure leaves every remaining player dropped out on an unbid lot, use a shared
 * pass when available; otherwise restore the most recent connected player so the lot cannot deadlock.
 */
export function changePresence(state: Round, seatId: string, presence: Presence, now: number): Transition {
  const index = state.seats.findIndex(seat => seat.id === seatId);
  const seat = state.seats[index];
  if (!seat || seat.presence === 'departed') return { ok: false, error: 'UNAUTHORIZED' };
  if (state.stage.phase === 'ABANDONED' || state.stage.phase === 'SHOWCASE') {
    return { ok: false, error: 'INVALID_PHASE' };
  }
  if (seat.presence === presence) return { ok: true, state };

  const next = nextRevision(state);
  next.seats[index]!.presence = presence;
  if (next.seats.every(player => player.presence === 'departed')) {
    next.stage = { phase: 'ABANDONED', deadline: null };
    return { ok: true, state: next };
  }

  const live = next.stage;
  if (live.phase === 'AUCTION_ACTIVE' && live.highestBidderId === null) {
    const eligible = next.seats.filter(player => inPlay(next, player));
    if (eligible.length === 0) {
      next.stage = { phase: 'AUCTION_RESOLVED', deadline: now + auctionTiming.settlementMs };
    } else if (eligible.every(player => live.droppedOut.includes(player.id))) {
      if (sharedLotPassesRemaining(next) > 0) {
        next.sharedLotPassesUsed = sharedLotPassesUsed(next) + 1;
        settleLot(next, live, now);
      } else {
        const restored = [...live.droppedOut]
          .reverse()
          .find(id => eligible.some(player => player.id === id && player.presence === 'connected'));
        if (restored) live.droppedOut = live.droppedOut.filter(id => id !== restored);
      }
    }
  }
  return { ok: true, state: next };
}
