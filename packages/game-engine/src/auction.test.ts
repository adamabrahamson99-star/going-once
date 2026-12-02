import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auctionTiming,
  changePresence,
  expireDeadline,
  playAuction,
  queueSize,
  sharedLotPassesRemaining,
  startRound,
  timerKey,
  type Round,
  type RoundInput,
  type Transition,
} from './auction.ts';

function fixture(count = 3, slots = 3, budget = 10, auctionSeconds: 10 | 15 | 20 | 30 = 15): RoundInput {
  return {
    roundId: 'round-1',
    settings: { budget, slots, auctionSeconds },
    seatIds: Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i)),
    items: Array.from({ length: queueSize(count, slots) }, (_, i) => ({ id: String(i), name: `Item ${i}`, rating: i % 101 })),
  };
}

function accepted(result: Transition): Round {
  assert.ok(result.ok, JSON.stringify(result));
  return result.state;
}

function tick(round: Round, now = round.stage.deadline!): Round {
  assert.notEqual(round.stage.deadline, null);
  return accepted(expireDeadline(round, timerKey(round), now));
}

function open(input = fixture()): Round {
  return tick(tick(startRound(input, 0)));
}

function live(round: Round) {
  assert.equal(round.stage.phase, 'AUCTION_ACTIVE');
  if (round.stage.phase !== 'AUCTION_ACTIVE') throw Error('Auction is not active');
  return round.stage;
}

const bid = (round: Round, actor: string, amount: number, now: number) =>
  accepted(playAuction(round, actor, { kind: 'bid', amount }, now));
const drop = (round: Round, actor: string, now: number) =>
  accepted(playAuction(round, actor, { kind: 'dropOut' }, now));

test('category reveal is followed by a server-authoritative three-second lot countdown', () => {
  const started = startRound(fixture(2), 1_000);
  assert.equal(started.stage.phase, 'CATEGORY_REVEAL');
  assert.equal(started.stage.deadline, 1_000 + auctionTiming.categoryRevealMs);
  const countdown = tick(started);
  assert.equal(countdown.stage.phase, 'LOT_COUNTDOWN');
  assert.equal(countdown.stage.deadline, 1_000 + auctionTiming.categoryRevealMs + auctionTiming.lotCountdownMs);
  assert.deepEqual(playAuction(countdown, 'A', { kind: 'bid', amount: 1 }, countdown.stage.deadline - 1), {
    ok: false,
    error: 'INVALID_PHASE',
  });
  const bidding = tick(countdown);
  assert.equal(bidding.stage.phase, 'AUCTION_ACTIVE');
  assert.equal(bidding.stage.deadline, null);
});

test('A01 every eligible player may bid and each accepted bid resets the inactivity timer', () => {
  let round = open(fixture(4, 3, 20, 15));
  assert.equal(live(round).deadline, null, 'the first bid is untimed');
  round = bid(round, 'C', 2, 10_000);
  assert.equal(live(round).deadline, 25_000);
  assert.equal(live(round).highestBidderId, 'C');
  round = bid(round, 'A', 5, 20_000);
  assert.equal(live(round).deadline, 35_000, 'the full timer restarts after the latest bid');
  round = bid(round, 'D', 7, 34_999);
  assert.equal(live(round).deadline, 49_999);
  assert.equal(live(round).bidSequence, 3);
  round = tick(round);
  assert.deepEqual(round.awards[0], { itemId: '0', winnerId: 'D', price: 7, reason: 'winning-bid' });
  assert.equal(round.seats.find(s => s.id === 'D')?.balance, 13);
});

test('A02 invalid, unaffordable, self-raising and dropped-out bids leave state unchanged', () => {
  let round = bid(open(), 'A', 2, 10_000);
  const snapshot = structuredClone(round);
  for (const amount of [-1, 0, 1, 2, 2.5, Infinity, NaN, '3']) {
    assert.equal(playAuction(round, 'B', { kind: 'bid', amount }, 10_001).ok, false);
  }
  assert.deepEqual(playAuction(round, 'B', { kind: 'bid', amount: 11 }, 10_001), {
    ok: false,
    error: 'INSUFFICIENT_FUNDS',
  });
  assert.deepEqual(playAuction(round, 'A', { kind: 'bid', amount: 3 }, 10_001), {
    ok: false,
    error: 'INVALID_BID',
  });
  assert.deepEqual(playAuction(round, 'outsider', { kind: 'bid', amount: 3 }, 10_001), {
    ok: false,
    error: 'UNAUTHORIZED',
  });
  assert.deepEqual(round, snapshot);
  round = drop(round, 'B', 10_002);
  assert.deepEqual(playAuction(round, 'B', { kind: 'bid', amount: 3 }, 10_003), {
    ok: false,
    error: 'DROPPED_OUT',
  });
});

test('A03 a reset timer makes the previous timeout stale and the deadline race settles once', () => {
  let round = bid(open(fixture(2, 3, 10, 10)), 'A', 2, 20_000);
  const firstTimer = timerKey(round);
  const firstDeadline = live(round).deadline!;
  round = bid(round, 'B', 3, firstDeadline - 1);
  assert.deepEqual(expireDeadline(round, firstTimer, firstDeadline), { ok: false, error: 'STALE_ACTION' });
  assert.deepEqual(playAuction(round, 'A', { kind: 'bid', amount: 4 }, live(round).deadline!), {
    ok: false,
    error: 'STALE_ACTION',
  });
  const due = timerKey(round);
  const settled = tick(round);
  assert.equal(expireDeadline(settled, due, live(round).deadline!).ok, false);
  assert.deepEqual(settled.awards.map(a => a.price), [3]);
});

test('P01 all players dropping out before a bid tosses one lot and spends one shared pass', () => {
  let round = open();
  round = drop(round, 'B', 10_000);
  round = drop(round, 'A', 10_001);
  assert.equal(live(round).highestBidderId, null);
  round = drop(round, 'C', 10_002);
  assert.equal(round.stage.phase, 'AUCTION_RESOLVED');
  assert.deepEqual(round.awards[0], { itemId: '0', winnerId: null, price: 0, reason: 'tossed' });
  assert.equal(sharedLotPassesRemaining(round), 2);
  assert.deepEqual(round.seats.map(s => s.balance), [10, 10, 10]);
});

test('P02 after three shared passes, the final player cannot drop out of an unbid lot', () => {
  let round = open(fixture(2));
  for (let tossed = 0; tossed < 3; tossed++) {
    round = drop(round, 'A', 20_000 + tossed * 10);
    round = drop(round, 'B', 20_001 + tossed * 10);
    assert.equal(sharedLotPassesRemaining(round), 2 - tossed);
    round = tick(round);
    round = tick(round);
  }
  round = drop(round, 'A', 30_000);
  assert.deepEqual(playAuction(round, 'B', { kind: 'dropOut' }, 30_001), {
    ok: false,
    error: 'NO_LOT_PASSES',
  });
  assert.equal(round.awards.length, 3);
  assert.equal(live(round).highestBidderId, null);
});

test('P03 drop out is permanent for the lot, but accepted bids stay binding until the timer', () => {
  let round = open();
  round = drop(round, 'C', 10_000);
  round = bid(round, 'A', 4, 10_001);
  round = drop(round, 'A', 10_002);
  round = drop(round, 'B', 10_003);
  assert.deepEqual(live(round).droppedOut, ['C', 'A', 'B']);
  assert.equal(round.stage.phase, 'AUCTION_ACTIVE', 'all-out after a bid still waits for inactivity expiry');
  round = tick(round);
  assert.equal(round.awards[0]?.winnerId, 'A');
  assert.equal(round.awards[0]?.price, 4);
});

test('P04 a $0 claim starts and resets the auction timer and may be outbid at $1', () => {
  let round = open(fixture(2, 3, 1, 20));
  round.seats[0]!.balance = 0;
  round = bid(round, 'A', 0, 5_000);
  assert.equal(live(round).highestBidderId, 'A');
  assert.equal(live(round).deadline, 25_000);
  round = bid(round, 'B', 1, 6_000);
  assert.equal(live(round).deadline, 26_000);
  round = tick(round);
  assert.equal(round.awards[0]?.winnerId, 'B');
  assert.equal(round.awards[0]?.price, 1);
});

test('A04 a highest accepted bid remains binding through disconnect and permanent departure', () => {
  let round = bid(open(), 'A', 7, 10_000);
  round = accepted(changePresence(round, 'A', 'disconnected', 10_001));
  assert.equal(live(round).deadline, 25_000, 'presence changes do not reset the inactivity timer');
  round = accepted(changePresence(round, 'A', 'departed', 10_002));
  round = tick(round);
  assert.equal(round.awards[0]?.winnerId, 'A');
  assert.equal(round.seats[0]?.balance, 3);
});

test('departure cannot deadlock an unbid lot after everyone remaining dropped out', () => {
  let round = open(fixture(3));
  round = drop(round, 'A', 10_000);
  round = drop(round, 'B', 10_001);
  round = accepted(changePresence(round, 'C', 'departed', 10_002));
  assert.equal(round.stage.phase, 'AUCTION_RESOLVED');
  assert.equal(sharedLotPassesRemaining(round), 2);
});

test('A07 permanent departure of every contender abandons with no award', () => {
  let round = open(fixture(2));
  round = accepted(changePresence(round, 'A', 'departed', 10_000));
  round = accepted(changePresence(round, 'B', 'departed', 10_001));
  assert.equal(round.stage.phase, 'ABANDONED');
  assert.equal(round.awards.length, 0);
});

test('A09 complete rounds fill every slot, conserve money and never exhaust the bounded queue', () => {
  for (let count = 2; count <= 8; count++) {
    for (let slots = 3; slots <= 5; slots++) {
      let round = open(fixture(count, slots, 10));
      let now = 100_000;
      while (round.stage.phase !== 'SHOWCASE') {
        if (round.stage.phase === 'LOT_COUNTDOWN' || round.stage.phase === 'AUCTION_RESOLVED') {
          round = tick(round);
          continue;
        }
        assert.equal(round.stage.phase, 'AUCTION_ACTIVE');
        const eligible = round.seats.find(
          seat => round.awards.filter(award => award.winnerId === seat.id).length < slots && seat.presence !== 'departed',
        );
        assert.ok(eligible);
        round = bid(round, eligible.id, eligible.balance === 0 ? 0 : 1, now++);
        round = tick(round);
      }
      assert.equal(round.awards.filter(award => award.winnerId !== null).length, count * slots);
      assert.ok(round.awards.length <= queueSize(count, slots));
      for (const seat of round.seats) {
        const spending = round.awards
          .filter(award => award.winnerId === seat.id)
          .reduce((sum, award) => sum + award.price, 0);
        assert.equal(spending + seat.balance, 10);
        assert.equal(round.awards.filter(award => award.winnerId === seat.id).length, slots);
      }
    }
  }
});

test('initialization validates and snapshots the new settings, queue and shared pass budget', () => {
  const input = fixture();
  const round = startRound(input, 0);
  input.items[0]!.name = 'Changed outside';
  assert.equal(round.items[0]?.name, 'Item 0');
  assert.equal(round.settings.auctionSeconds, 15);
  assert.equal(sharedLotPassesRemaining(round), 3);
  assert.equal(queueSize(3, 3), 12);
  assert.throws(() => startRound({ ...fixture(2), seatIds: ['A', 'A'] }, 0));
});
