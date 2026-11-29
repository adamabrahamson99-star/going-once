import { randomInt } from 'node:crypto';
import { lobbySettingsSchema } from '@going-once/shared';
import { z } from 'zod';

const roundInput = z.strictObject({
  roundId: z.string().min(1),
  settings: lobbySettingsSchema.pick({ budget: true, slots: true, turnSeconds: true }),
  seatIds: z.array(z.string().min(1)).min(2).max(8),
  items: z.array(z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    rating: z.number().int().min(0).max(100),
  })).max(80),
}).superRefine(({ seatIds, items, settings }, ctx) => {
  if (new Set(seatIds).size !== seatIds.length) {
    ctx.addIssue({ code: 'custom', message: 'Seat IDs must be distinct' });
  }
  if (items.length !== seatIds.length * settings.slots || new Set(items.map(item => item.id)).size !== items.length) {
    ctx.addIssue({ code: 'custom', message: 'The round needs one distinct item per slot' });
  }
});

export type RoundInput = z.input<typeof roundInput>;
type Presence = 'connected' | 'disconnected' | 'departed';

type Lot = {
  highBid: number;
  leaderId: string | null;
  passed: string[];
};

type ActiveTurn = Lot & {
  phase: 'AUCTION_ACTIVE';
  activeId: string;
  turnId: string;
  biddingDeadline: number | null;
  deadline: number | null;
};

type Stage =
  | ActiveTurn
  | { phase: 'CATEGORY_REVEAL' | 'AUCTION_RESOLVED'; deadline: number }
  | { phase: 'SHOWCASE' | 'ABANDONED'; deadline: null };

export type Award = {
  itemId: string;
  winnerId: string;
  price: number;
  reason: 'winning-bid' | 'zero-balance' | 'highest-balance';
};

// Private server snapshot. The queue includes unrevealed item ratings.
export type Round = {
  roundId: string;
  settings: RoundInput['settings'];
  items: RoundInput['items'];
  seats: { id: string; balance: number; presence: Presence }[];
  initialAnchor: number;
  revision: number;
  stage: Stage;
  awards: Award[];
};

export const auctionTiming = {
  categoryRevealMs: 2000,
  settlementMs: 1000,
  disconnectedTurnMs: 10000,
} as const;

export function startRound(input: RoundInput, now: number, drawSeat: (count: number) => number = randomInt): Round {
  const { roundId, settings, seatIds, items } = roundInput.parse(input);
  const initialAnchor = z.number().int().min(0).max(seatIds.length - 1).parse(drawSeat(seatIds.length));
  return {
    roundId, settings, items, initialAnchor,
    revision: 0,
    seats: seatIds.map(id => ({ id, balance: settings.budget, presence: 'connected' })),
    stage: { phase: 'CATEGORY_REVEAL', deadline: now + auctionTiming.categoryRevealMs },
    awards: [],
  };
}

type Seat = Round['seats'][number];

function clockwise(state: Round, start: number): Seat[] {
  return state.seats.slice(start).concat(state.seats.slice(0, start));
}

function anchor(state: Round): number {
  return (state.initialAnchor + state.awards.length) % state.seats.length;
}

function hasRoom(state: Round, seat: Seat): boolean {
  return state.awards.filter(award => award.winnerId === seat.id).length < state.settings.slots;
}

function canChallenge(state: Round, seat: Seat, lot: Lot): boolean {
  return seat.presence !== 'departed' && seat.balance > lot.highBid &&
    seat.id !== lot.leaderId && !lot.passed.includes(seat.id) && hasRoom(state, seat);
}

function turnDeadline(seat: Seat, biddingDeadline: number | null, now: number): number | null {
  if (seat.presence !== 'disconnected') return biddingDeadline;
  return Math.min(biddingDeadline ?? Infinity, now + auctionTiming.disconnectedTurnMs);
}

// Called on a private copy. A committed revision contains both debit and ownership.
function advanceLot(state: Round, lot: Lot, start: number, now: number): void {
  const next = clockwise(state, start).find(seat => canChallenge(state, seat, lot));
  if (next) {
    const seconds = state.settings.turnSeconds;
    const biddingDeadline = seconds === null ? null : now + seconds * 1000;
    state.stage = {
      phase: 'AUCTION_ACTIVE', highBid: lot.highBid, leaderId: lot.leaderId, passed: lot.passed,
      activeId: next.id, turnId: `${state.roundId}/${state.revision}`,
      biddingDeadline, deadline: turnDeadline(next, biddingDeadline, now),
    };
    return;
  }

  let winner = state.seats.find(seat => seat.id === lot.leaderId);
  let reason: Award['reason'] = 'winning-bid';
  if (!winner) {
    const eligible = clockwise(state, anchor(state)).filter(seat => hasRoom(state, seat));
    const bankrupt = eligible.find(seat => seat.balance === 0);
    winner = bankrupt ?? eligible.reduce((best, seat) => seat.balance > best.balance ? seat : best);
    reason = bankrupt ? 'zero-balance' : 'highest-balance';
  }

  const item = state.items[state.awards.length]!;
  winner.balance -= lot.highBid;
  state.awards.push({ itemId: item.id, winnerId: winner.id, price: lot.highBid, reason });
  state.stage = { phase: 'AUCTION_RESOLVED', deadline: now + auctionTiming.settlementMs };
}

function afterSeat(state: Round, id: string): number {
  return (state.seats.findIndex(seat => seat.id === id) + 1) % state.seats.length;
}

type ErrorCode = 'INVALID_PHASE' | 'NOT_TURN' | 'STALE_ACTION' | 'INVALID_BID' | 'INSUFFICIENT_FUNDS' | 'UNAUTHORIZED';
export type Transition = { ok: true; state: Round } | { ok: false; error: ErrorCode };

function nextRevision(state: Round): Round {
  const next = structuredClone(state);
  next.revision += 1;
  return next;
}

const playerCommand = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('bid'), turnId: z.string(), amount: z.number().int().positive() }),
  z.strictObject({ kind: z.literal('pass'), turnId: z.string() }),
]);

// The server supplies the authenticated actor separately from the command payload.
export function playTurn(state: Round, actorId: string, input: unknown, now: number): Transition {
  const command = playerCommand.safeParse(input);
  if (!command.success) return { ok: false, error: 'INVALID_BID' };
  const seat = state.seats.find(player => player.id === actorId);
  if (!seat || seat.presence !== 'connected') return { ok: false, error: 'UNAUTHORIZED' };
  const turn = state.stage;
  if (turn.phase !== 'AUCTION_ACTIVE') return { ok: false, error: 'INVALID_PHASE' };
  if (command.data.turnId !== turn.turnId || (turn.deadline !== null && now >= turn.deadline)) {
    return { ok: false, error: 'STALE_ACTION' };
  }
  if (turn.activeId !== actorId) return { ok: false, error: 'NOT_TURN' };

  let lot: Lot;
  if (command.data.kind === 'bid') {
    const amount = command.data.amount;
    if (amount <= turn.highBid) return { ok: false, error: 'INVALID_BID' };
    if (amount > seat.balance) return { ok: false, error: 'INSUFFICIENT_FUNDS' };
    lot = { highBid: amount, leaderId: actorId, passed: [...turn.passed] };
  } else {
    lot = { ...turn, passed: [...turn.passed, actorId] };
  }

  const next = nextRevision(state);
  advanceLot(next, lot, afterSeat(state, actorId), now);
  return { ok: true, state: next };
}

export type TimerKey = { roundId: string; revision: number; turnId: string | null };

export function timerKey(state: Round): TimerKey {
  return { roundId: state.roundId, revision: state.revision,
    turnId: state.stage.phase === 'AUCTION_ACTIVE' ? state.stage.turnId : null };
}

// A due event advances one persisted phase. A scheduler can safely retry a stale key.
export function expireDeadline(state: Round, key: TimerKey, now: number): Transition {
  const expected = timerKey(state);
  const stage = state.stage;
  if (key.roundId !== expected.roundId || key.revision !== expected.revision || key.turnId !== expected.turnId ||
      stage.deadline === null || now < stage.deadline) {
    return { ok: false, error: 'STALE_ACTION' };
  }

  const next = nextRevision(state);
  if (stage.phase === 'AUCTION_ACTIVE') {
    advanceLot(next, { ...stage, passed: [...stage.passed, stage.activeId] }, afterSeat(state, stage.activeId), now);
  } else if (state.awards.length === state.items.length) {
    next.stage = { phase: 'SHOWCASE', deadline: null };
  } else {
    advanceLot(next, { highBid: 0, leaderId: null, passed: [] }, anchor(state), now);
  }
  return { ok: true, state: next };
}

// The session service confirms permanent departure and filters obsolete socket
// events. This reducer handles their consequences for the auction.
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
  const turn = next.stage;
  if (next.seats.every(player => player.presence === 'departed')) {
    next.stage = { phase: 'ABANDONED', deadline: null };
  } else if (turn.phase === 'AUCTION_ACTIVE') {
    if (presence === 'departed' && turn.activeId === seatId) {
      advanceLot(next, { ...turn, passed: [...turn.passed, seatId] }, afterSeat(next, seatId), now);
    } else if (turn.activeId === seatId && (turn.deadline === null || now < turn.deadline)) {
      // Reconnecting before grace expires restores the original bidding deadline.
      turn.deadline = turnDeadline(next.seats[index]!, turn.biddingDeadline, now);
    }
  }
  return { ok: true, state: next };
}
