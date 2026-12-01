import { randomInt } from 'node:crypto';
import { rules } from '@going-once/shared';
import { z } from 'zod';

// Round settings are checked structurally; lobby presets are enforced where settings are edited.
const roundSettings = z.strictObject({
  budget: z.number().int().min(1).max(1000),
  slots: z.number().int().min(1).max(10),
  turnSeconds: z.literal([30, 60]).nullable(),
});

const roundInput = z.strictObject({
  roundId: z.string().min(1),
  settings: roundSettings,
  seatIds: z.array(z.string().min(1)).min(2).max(8),
  // The queue holds one item per slot plus spares that replace tossed lots.
  items: z.array(z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    rating: z.number().int().min(0).max(100),
  })).max(120),
}).superRefine(({ seatIds, items, settings }, ctx) => {
  if (new Set(seatIds).size !== seatIds.length) {
    ctx.addIssue({ code: 'custom', message: 'Seat IDs must be distinct' });
  }
  if (items.length < seatIds.length * settings.slots || new Set(items.map(item => item.id)).size !== items.length) {
    ctx.addIssue({ code: 'custom', message: 'The round needs at least one distinct item per slot' });
  }
});

/** Items a round must queue: one per slot plus a spare for every pass that could toss a lot. */
export function queueSize(seats: number, slots: number) {
  return seats * (slots + rules.passesPerRound);
}

export type RoundInput = z.input<typeof roundInput>;
type Presence = 'connected' | 'disconnected' | 'departed';

type Lot = {
  highBid: number;
  leaderId: string | null;
  // Seats out of this lot: they passed, dropped out, left, or were skipped while disconnected.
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

// One entry per lot, in queue order, so entry i always describes items[i].
export type Award = {
  itemId: string;
  /** Null when every player passed and the item was tossed. */
  winnerId: string | null;
  price: number;
  // 'highest-balance' only appears in rounds played before v2.1.
  reason: 'winning-bid' | 'zero-balance' | 'highest-balance' | 'tossed';
};

// Private server snapshot. The queue includes unrevealed item ratings.
export type Round = {
  roundId: string;
  settings: RoundInput['settings'];
  items: RoundInput['items'];
  // passes is missing from rounds persisted before v2.1; read it with passesOf().
  seats: { id: string; balance: number; presence: Presence; passes?: number }[];
  initialAnchor: number;
  revision: number;
  stage: Stage;
  awards: Award[];
};

export const auctionTiming = {
  categoryRevealMs: 3500,
  settlementMs: 1000,
  disconnectedTurnMs: 10000,
} as const;

export function startRound(input: RoundInput, now: number, drawSeat: (count: number) => number = randomInt): Round {
  const { roundId, settings, seatIds, items } = roundInput.parse(input);
  const initialAnchor = z.number().int().min(0).max(seatIds.length - 1).parse(drawSeat(seatIds.length));
  return {
    roundId, settings, items, initialAnchor,
    revision: 0,
    seats: seatIds.map(id => ({ id, balance: settings.budget, presence: 'connected', passes: rules.passesPerRound })),
    stage: { phase: 'CATEGORY_REVEAL', deadline: now + auctionTiming.categoryRevealMs },
    awards: [],
  };
}

type Seat = Round['seats'][number];

export function passesOf(seat: Seat): number {
  return seat.passes ?? rules.passesPerRound;
}

function clockwise(state: Round, start: number): Seat[] {
  return state.seats.slice(start).concat(state.seats.slice(0, start));
}

function anchor(state: Round): number {
  return (state.initialAnchor + state.awards.length) % state.seats.length;
}

function hasRoom(state: Round, seat: Seat): boolean {
  return state.awards.filter(award => award.winnerId === seat.id).length < state.settings.slots;
}

/** Seats that can still receive items. Departed seats stop receiving items. */
function inPlay(state: Round, seat: Seat): boolean {
  return seat.presence !== 'departed' && hasRoom(state, seat);
}

/** The round ends when everyone still playing has a full collection, or the queue runs out. */
export function roundComplete(state: Round): boolean {
  return state.awards.length >= state.items.length || !state.seats.some(seat => inPlay(state, seat));
}

// A seat gets a turn if it can raise, or if nobody has bid yet and it has $0 (it may claim the item free).
function canAct(state: Round, seat: Seat, lot: Lot): boolean {
  if (!inPlay(state, seat) || seat.id === lot.leaderId || lot.passed.includes(seat.id)) return false;
  return seat.balance > lot.highBid || (lot.leaderId === null && seat.balance === 0);
}

function turnDeadline(seat: Seat, biddingDeadline: number | null, now: number): number | null {
  if (seat.presence !== 'disconnected') return biddingDeadline;
  return Math.min(biddingDeadline ?? Infinity, now + auctionTiming.disconnectedTurnMs);
}

function afterSeat(state: Round, id: string): number {
  return (state.seats.findIndex(seat => seat.id === id) + 1) % state.seats.length;
}

// Called on a private copy. A committed revision contains both debit and ownership.
function advanceLot(state: Round, lot: Lot, start: number, now: number): void {
  for (;;) {
    const next = clockwise(state, start).find(seat => canAct(state, seat, lot));
    if (!next) break;
    // Out of passes with nothing to spend: must take the unbid item for $0, unless someone outbids.
    if (next.balance === 0 && lot.leaderId === null && passesOf(next) === 0) {
      lot = { ...lot, leaderId: next.id, highBid: 0 };
      start = afterSeat(state, next.id);
      continue;
    }
    const seconds = state.settings.turnSeconds;
    const biddingDeadline = seconds === null ? null : now + seconds * 1000;
    state.stage = {
      phase: 'AUCTION_ACTIVE', highBid: lot.highBid, leaderId: lot.leaderId, passed: lot.passed,
      activeId: next.id, turnId: `${state.roundId}/${state.revision}`,
      biddingDeadline, deadline: turnDeadline(next, biddingDeadline, now),
    };
    return;
  }

  const item = state.items[state.awards.length]!;
  const winner = state.seats.find(seat => seat.id === lot.leaderId);
  if (winner) {
    winner.balance -= lot.highBid;
    state.awards.push({
      itemId: item.id, winnerId: winner.id, price: lot.highBid,
      reason: lot.highBid === 0 ? 'zero-balance' : 'winning-bid',
    });
  } else {
    // Everyone passed: the item is tossed and nobody receives it.
    state.awards.push({ itemId: item.id, winnerId: null, price: 0, reason: 'tossed' });
  }
  state.stage = { phase: 'AUCTION_RESOLVED', deadline: now + auctionTiming.settlementMs };
}

type ErrorCode =
  | 'INVALID_PHASE' | 'NOT_TURN' | 'STALE_ACTION' | 'INVALID_BID' | 'INSUFFICIENT_FUNDS' | 'UNAUTHORIZED' | 'NO_PASSES';
export type Transition = { ok: true; state: Round } | { ok: false; error: ErrorCode };

function nextRevision(state: Round): Round {
  const next = structuredClone(state);
  next.revision += 1;
  return next;
}

/**
 * Takes the seat out of the lot on the private copy. Owner decision (v2.2): declining a lot nobody
 * has bid on costs a pass; dropping out while someone else is winning is free, because that lot
 * still ends with an owner.
 */
function leaveLot(next: Round, seatId: string, lot: Lot): Lot {
  if (lot.leaderId === null) {
    const seat = next.seats.find(s => s.id === seatId)!;
    seat.passes = passesOf(seat) - 1;
  }
  return { ...lot, passed: [...lot.passed, seatId] };
}

const playerCommand = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('bid'), turnId: z.string(), amount: z.number().int().nonnegative() }),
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

  const next = nextRevision(state);
  let lot: Lot;
  if (command.data.kind === 'bid') {
    const amount = command.data.amount;
    // $0 is a free claim, allowed only for a player with $0 on a lot nobody has bid on.
    const claim = amount === 0 && seat.balance === 0 && turn.leaderId === null;
    if (!claim && amount <= turn.highBid) return { ok: false, error: 'INVALID_BID' };
    if (amount > seat.balance) return { ok: false, error: 'INSUFFICIENT_FUNDS' };
    lot = { highBid: amount, leaderId: actorId, passed: [...turn.passed] };
  } else {
    // Only declining an unbid lot needs a pass; dropping out of a lot someone is winning is free.
    if (turn.leaderId === null && passesOf(seat) <= 0) return { ok: false, error: 'NO_PASSES' };
    lot = leaveLot(next, actorId, turn);
  }

  advanceLot(next, lot, afterSeat(state, actorId), now);
  return { ok: true, state: next };
}

export type TimerKey = { roundId: string; revision: number; turnId: string | null };

export function timerKey(state: Round): TimerKey {
  return { roundId: state.roundId, revision: state.revision,
    turnId: state.stage.phase === 'AUCTION_ACTIVE' ? state.stage.turnId : null };
}

// When a turn runs out while someone is winning, the player drops out for free. On an unbid lot a
// pass is spent if one is left; otherwise a connected player makes the minimum bid (claims for $0
// when broke), and a disconnected one is skipped without spending money.
function expireTurn(next: Round, stage: ActiveTurn, now: number): void {
  const seat = next.seats.find(s => s.id === stage.activeId)!;
  let lot: Lot;
  if (stage.leaderId !== null || passesOf(seat) > 0) lot = leaveLot(next, seat.id, stage);
  else if (seat.presence === 'disconnected') lot = { ...stage, passed: [...stage.passed, seat.id] };
  else lot = { ...stage, highBid: seat.balance === 0 ? 0 : stage.highBid + 1, leaderId: seat.id };
  advanceLot(next, lot, afterSeat(next, seat.id), now);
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
    expireTurn(next, stage, now);
  } else if (roundComplete(state)) {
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
      // A departed seat leaves the lot without spending a pass; it can no longer receive items.
      advanceLot(next, { ...turn, passed: [...turn.passed, seatId] }, afterSeat(next, seatId), now);
    } else if (turn.activeId === seatId && (turn.deadline === null || now < turn.deadline)) {
      // Reconnecting before grace expires restores the original bidding deadline.
      turn.deadline = turnDeadline(next.seats[index]!, turn.biddingDeadline, now);
    }
  }
  return { ok: true, state: next };
}
