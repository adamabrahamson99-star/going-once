import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auctionTiming, changePresence, expireDeadline, passesOf, playTurn, queueSize, roundComplete, startRound, timerKey,
  type Round, type RoundInput, type Transition,
} from './auction.ts';

function fixture(count = 3, slots = 3, budget = 10, turnSeconds: RoundInput['settings']['turnSeconds'] = 30): RoundInput {
  return {
    roundId: 'round-1',
    settings: { budget, slots, turnSeconds },
    seatIds: Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i)),
    items: Array.from({ length: queueSize(count, slots) }, (_, i) => ({ id: String(i), name: `Item ${i}`, rating: i % 101 })),
  };
}

function accepted(result: Transition): Round {
  assert.ok(result.ok, JSON.stringify(result));
  return result.state;
}

function tick(round: Round): Round {
  assert.notEqual(round.stage.deadline, null);
  return accepted(expireDeadline(round, timerKey(round), round.stage.deadline!));
}

function open(input = fixture(), anchor = 0): Round {
  return tick(startRound(input, 0, () => anchor));
}

function turn(round: Round) {
  const stage = round.stage;
  assert.ok(stage.phase === 'AUCTION_ACTIVE', stage.phase);
  return stage;
}

function play(round: Round, actor: string, now: number, amount?: number): Round {
  const turnId = turn(round).turnId;
  const cmd = amount === undefined ? { kind: 'pass', turnId } : { kind: 'bid', turnId, amount };
  return accepted(playTurn(round, actor, cmd, now));
}

test('the category and prompt remain on screen for the extended reveal window', () => {
  const started = startRound(fixture(2), 1_000, () => 0);
  assert.equal(started.stage.phase, 'CATEGORY_REVEAL');
  assert.equal(started.stage.deadline, 1_000 + auctionTiming.categoryRevealMs);
  assert.equal(expireDeadline(started, timerKey(started), started.stage.deadline - 1).ok, false);
  assert.equal(accepted(expireDeadline(started, timerKey(started), started.stage.deadline)).stage.phase, 'AUCTION_ACTIVE');
});

const passes = (r: Round) => Object.fromEntries(r.seats.map(s => [s.id, passesOf(s)]));

test('A01 ascending bids, free drop-outs once someone bids, and clockwise rotation from the anchor', () => {
  let r = open(fixture(4), 2);
  const initial = r;
  assert.deepEqual(passes(r), { A: 3, B: 3, C: 3, D: 3 });
  assert.equal(turn(r).activeId, 'C');
  r = play(r, 'C', 2001, 1);
  r = play(r, 'D', 2002);
  r = play(r, 'A', 2003, 2);
  r = play(r, 'B', 2004);
  r = play(r, 'C', 2005, 3);
  assert.equal(turn(r).activeId, 'A');
  assert.deepEqual(turn(r).passed, ['D', 'B']);
  r = play(r, 'A', 2006);
  assert.equal(r.stage.phase, 'AUCTION_RESOLVED');
  assert.equal(r.awards[0]?.winnerId, 'C');
  assert.deepEqual(passes(r), { A: 3, B: 3, C: 3, D: 3 }, 'dropping out while someone leads is free');
  assert.equal(turn(tick(r)).activeId, 'D');
  assert.equal(initial.awards.length, 0);
  assert.equal(turn(initial).highBid, 0);
});

test('A02 invalid, unauthorized and out-of-turn actions leave the input unchanged', () => {
  const r = play(open(), 'A', 2000, 2);
  const snapshot = structuredClone(r);
  const { turnId } = turn(r);
  for (const amount of [-1, 0, 1, 2, 2.5, Infinity, NaN, '3']) {
    assert.deepEqual(playTurn(r, 'B', { kind: 'bid', turnId, amount }, 2001), { ok: false, error: 'INVALID_BID' });
  }
  const bid = { kind: 'bid', amount: 3, turnId };
  assert.deepEqual(playTurn(r, 'B', { ...bid, amount: 11 }, 2001), { ok: false, error: 'INSUFFICIENT_FUNDS' });
  assert.deepEqual(playTurn(r, 'C', bid, 2001), { ok: false, error: 'NOT_TURN' });
  assert.deepEqual(playTurn(r, 'outsider', bid, 2001), { ok: false, error: 'UNAUTHORIZED' });
  assert.deepEqual(playTurn(r, 'B', { ...bid, playerId: 'C' }, 2001), { ok: false, error: 'INVALID_BID' });
  assert.deepEqual(r, snapshot);
});

test('A03 serialized bid and timeout in either order accept at most one action for the turn', () => {
  const r = open(fixture(2));
  const key = timerKey(r);
  const bid = { kind: 'bid', turnId: turn(r).turnId, amount: 4 };
  const deadline = turn(r).deadline!;
  const wonRace = accepted(playTurn(r, 'A', bid, deadline - 1));
  assert.deepEqual(playTurn(wonRace, 'A', bid, deadline), { ok: false, error: 'STALE_ACTION' });
  assert.deepEqual(expireDeadline(wonRace, key, deadline), { ok: false, error: 'STALE_ACTION' });

  assert.equal(expireDeadline(r, key, deadline - 1).ok, false);
  assert.deepEqual(playTurn(r, 'A', bid, deadline), { ok: false, error: 'STALE_ACTION' });
  const timedOut = accepted(expireDeadline(r, key, deadline));
  assert.equal(expireDeadline(timedOut, key, deadline).ok, false);
  assert.equal(playTurn(timedOut, 'A', bid, deadline).ok, false);
  assert.equal(turn(timedOut).activeId, 'B');
  assert.deepEqual(turn(timedOut).passed, ['A']);
  assert.equal(passesOf(timedOut.seats[0]!), 2, 'a timeout with passes left spends one');
  const settled = tick(wonRace);
  const restored: Round = JSON.parse(JSON.stringify(settled));
  assert.equal(expireDeadline(restored, timerKey(wonRace), deadline + 5000).ok, false);
  assert.deepEqual(restored.awards.map(a => a.price), [4]);
  assert.equal(restored.seats[0]?.balance, 6);
  const nextLotTime = restored.stage.deadline!;
  const laterTurn = play(tick(restored), 'B', nextLotTime);
  assert.equal(turn(laterTurn).activeId, 'A');
  assert.deepEqual(playTurn(laterTurn, 'A', bid, nextLotTime), { ok: false, error: 'STALE_ACTION' });
});

test('A04 only the final leader pays once, including when a binding bid survives departure', () => {
  let r = play(open(), 'A', 2000, 7);
  assert.equal(r.seats[0]?.balance, 10);
  assert.equal(r.awards.length, 0);
  r = accepted(changePresence(r, 'A', 'departed', 2001));
  r = play(r, 'B', 2002);
  r = play(r, 'C', 2003);
  assert.deepEqual(r.awards, [{ itemId: '0', winnerId: 'A', price: 7, reason: 'winning-bid' }]);
  assert.equal(r.seats[0]?.balance, 3);
  assert.equal(tick(r).seats[0]?.balance, 3);
});

test('P01 when every player passes, the item is tossed and the next one comes up', () => {
  let r = open(fixture(3), 1);
  r = play(r, 'B', 2000);
  r = play(r, 'C', 2000);
  r = play(r, 'A', 2000);
  assert.deepEqual(r.awards, [{ itemId: '0', winnerId: null, price: 0, reason: 'tossed' }]);
  assert.deepEqual(r.seats.map(s => s.balance), [10, 10, 10], 'nobody pays for a tossed lot');
  assert.deepEqual(passes(r), { A: 2, B: 2, C: 2 });
  assert.equal(r.stage.phase, 'AUCTION_RESOLVED');
  r = tick(r);
  assert.equal(turn(r).activeId, 'C', 'the anchor still rotates after a toss');
  r = play(r, 'C', 3000, 1);
  r = play(r, 'A', 3000);
  r = play(r, 'B', 3000);
  assert.deepEqual(r.awards[1], { itemId: '1', winnerId: 'C', price: 1, reason: 'winning-bid' });
  assert.equal(r.awards.filter(a => a.winnerId === null).length, 1, 'a tossed item never fills a slot');
});

test('P02 out of passes on an unbid lot: must open the bidding; a timeout bids $1 for them', () => {
  let r = play(open(fixture(2)), 'A', 2000); // A declines the unbid lot and spends a pass.
  assert.deepEqual(passes(r), { A: 2, B: 3 });
  r.seats[1]!.passes = 0;
  assert.deepEqual(playTurn(r, 'B', { kind: 'pass', turnId: turn(r).turnId }, 2001), { ok: false, error: 'NO_PASSES' });
  r = tick(r);
  assert.equal(r.stage.phase, 'AUCTION_RESOLVED', 'A already passed, so the timeout bid wins');
  assert.deepEqual(r.awards[0], { itemId: '0', winnerId: 'B', price: 1, reason: 'winning-bid' });
  assert.equal(r.seats[1]!.balance, 9);
});

test('P08 dropping out while someone is winning is free, even with no passes, and so is a timeout', () => {
  const bid = play(open(fixture(3)), 'A', 2000, 3);
  bid.seats[1]!.passes = 0;
  let r = play(bid, 'B', 2001);
  assert.deepEqual(passes(r), { A: 3, B: 0, C: 3 }, 'a player with no passes can still let the leader have it');
  assert.deepEqual(turn(r).passed, ['B']);
  r = tick(r); // C runs out the clock while A leads.
  assert.deepEqual(passes(r), { A: 3, B: 0, C: 3 }, 'running out the clock while someone leads is a free drop');
  assert.deepEqual(r.awards[0], { itemId: '0', winnerId: 'A', price: 3, reason: 'winning-bid' });

  // A $0 claim counts as someone winning: the other player can drop out free.
  let claim = tick(play(open(fixture(2, 3, 5), 0), 'A', 2000, 5));
  claim = play(claim, 'B', 3000); // B declines unbid lot 2 (costs a pass), so broke A gets a turn.
  claim = play(claim, 'A', 3001, 0);
  assert.deepEqual(claim.awards[1], { itemId: '1', winnerId: 'A', price: 0, reason: 'zero-balance' });
  assert.deepEqual(passes(claim), { A: 3, B: 2 });
});

test('P03 broke with no passes: the unbid item is theirs for $0 unless someone outbids', () => {
  let r = open(fixture(2, 3, 5), 0);
  r = tick(play(r, 'A', 2000, 5)); // A spends everything; B cannot afford to raise.
  r.seats[0]!.passes = 0;
  // Next lot starts at B. B passes, so A (broke, no passes) automatically takes it for $0.
  r = play(r, 'B', 3000);
  assert.deepEqual(r.awards[1], { itemId: '1', winnerId: 'A', price: 0, reason: 'zero-balance' });

  let outbid = tick(r);
  outbid.seats[0]!.passes = 0;
  assert.equal(turn(outbid).activeId, 'B', 'A leads at $0 without taking a turn');
  assert.equal(turn(outbid).leaderId, 'A');
  outbid = play(outbid, 'B', 4000, 1);
  assert.equal(outbid.awards[2]?.winnerId, 'B', 'a $1 bid beats the free claim');
});

test('P04 broke with passes left: claim for $0 or pass; $0 is only allowed for that case', () => {
  let r = open(fixture(2, 3, 5), 0);
  r = tick(play(r, 'A', 2000, 5));
  r = play(r, 'B', 3000); // B passes on lot 2, so broke A gets a turn.
  assert.equal(turn(r).activeId, 'A');
  const claimed = play(r, 'A', 3001, 0);
  assert.deepEqual(claimed.awards[1], { itemId: '1', winnerId: 'A', price: 0, reason: 'zero-balance' });
  const tossed = play(r, 'A', 3001);
  assert.equal(tossed.awards[1]?.reason, 'tossed');
  assert.equal(passesOf(tossed.seats[0]!), 2);

  const solvent = open(fixture(2));
  assert.deepEqual(playTurn(solvent, 'A', { kind: 'bid', turnId: turn(solvent).turnId, amount: 0 }, 2000),
    { ok: false, error: 'INVALID_BID' }, 'a player with money cannot claim for $0');
});

test('P05 sole solvent seat chooses to bid or pass; the broke seat then claims or passes', () => {
  const r = tick(play(open(fixture(2, 3, 2)), 'A', 2000, 2));
  assert.equal(turn(r).activeId, 'B');
  assert.equal(play(r, 'B', 3000, 1).awards[1]?.price, 1);
  const passed = play(r, 'B', 3000);
  assert.equal(turn(passed).activeId, 'A');
  assert.equal(play(passed, 'A', 3001, 0).awards[1]?.winnerId, 'A');
  assert.equal(play(passed, 'A', 3001).awards[1]?.winnerId, null);
});

test('P06 departed seats stop receiving items and the round ends when everyone else is full', () => {
  let r = open(fixture(2, 3), 0);
  r = accepted(changePresence(r, 'B', 'departed', 2000));
  while (r.stage.phase !== 'SHOWCASE') {
    if (r.stage.phase === 'AUCTION_ACTIVE') {
      assert.equal(turn(r).activeId, 'A');
      r = play(r, 'A', 3000, turn(r).highBid + 1);
    } else r = tick(r);
  }
  assert.deepEqual(r.awards.map(a => a.winnerId), ['A', 'A', 'A']);
  assert.ok(roundComplete(r));
});

test('P07 a disconnected seat with no passes is skipped without spending money', () => {
  let r = open(fixture(2, 3, 10, null), 0);
  r.seats[0]!.passes = 0;
  r = accepted(changePresence(r, 'A', 'disconnected', 2500));
  r = tick(r);
  assert.equal(turn(r).activeId, 'B');
  assert.deepEqual(turn(r).passed, ['A']);
  assert.equal(turn(r).leaderId, null);
  assert.equal(r.seats[0]!.balance, 10);
});

test('A07 permanent departure of every contender abandons with no extra awards', () => {
  let r = open(fixture(2));
  r = accepted(changePresence(r, 'A', 'departed', 2000));
  assert.equal(turn(r).activeId, 'B');
  r = accepted(changePresence(r, 'B', 'departed', 2000));
  assert.equal(r.stage.phase, 'ABANDONED');
  assert.equal(r.stage.deadline, null);
  assert.equal(r.awards.length, 0);
});

function seeded(seed: number) {
  return (limit: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * limit);
  };
}

test('A09 seeded complete rounds fill every slot, conserve money and never run out of items', () => {
  for (let count = 2; count <= 8; count++) {
    for (const slots of [3, 4, 5, 10]) {
      for (let trial = 0; trial < 4; trial++) {
        const random = seeded(count * 10000 + slots * 100 + trial);
        const budget = [1, 10, 50, 1000][trial]!;
        const input = fixture(count, slots, budget, trial % 2 === 0 ? null : 30);
        let now = 0;
        let r = startRound(input, now, random);
        let steps = 0;
        while (r.stage.phase !== 'SHOWCASE') {
          assert.ok(++steps <= input.items.length * (count + budget + 4) + 2, 'round must terminate');
          if (r.stage.phase !== 'AUCTION_ACTIVE') {
            assert.ok(r.stage.deadline !== null);
            now = r.stage.deadline;
            r = tick(r);
            continue;
          }
          const active = r.seats.find(s => s.id === turn(r).activeId)!;
          const held = r.awards.filter(a => a.winnerId === active.id).length;
          assert.ok(held < slots);
          assert.ok(active.balance > r.stage.highBid || (active.balance === 0 && r.stage.leaderId === null));
          assert.ok(!r.stage.passed.includes(active.id) && active.id !== r.stage.leaderId);
          const choice = random(6);
          if (choice === 0 && r.stage.deadline !== null) {
            now = r.stage.deadline;
            r = tick(r);
          } else if (choice <= 2 && (r.stage.leaderId !== null || passesOf(active) > 0)) {
            r = play(r, active.id, now);
          } else if (active.balance === 0) {
            r = play(r, active.id, now, 0);
          } else {
            const amount = r.stage.highBid + 1 + random(active.balance - r.stage.highBid);
            r = play(r, active.id, now, amount);
          }
        }
        assert.ok(r.awards.length <= input.items.length);
        assert.deepEqual(r.awards.map(a => a.itemId), input.items.slice(0, r.awards.length).map(item => item.id));
        for (const seat of r.seats) {
          const wins = r.awards.filter(a => a.winnerId === seat.id);
          assert.equal(wins.length, slots, 'every slot fills before the spare items run out');
          assert.ok(seat.balance >= 0);
          assert.ok(passesOf(seat) >= 0);
          assert.equal(seat.balance + wins.reduce((sum, a) => sum + a.price, 0), budget);
        }
      }
    }
  }
});

test('disconnect grace, earlier configured deadlines and reconnect use the server clock', () => {
  let r = open(fixture(2, 3, 10, null));
  assert.equal(turn(r).deadline, null);
  r = accepted(changePresence(r, 'A', 'disconnected', 2500));
  assert.equal(turn(r).deadline, 12500);
  const reconnect = accepted(changePresence(r, 'A', 'connected', 12499));
  assert.equal(turn(reconnect).deadline, null);
  assert.equal(expireDeadline(reconnect, timerKey(r), 12500).ok, false);
  const late = accepted(changePresence(r, 'A', 'connected', 12500));
  assert.equal(playTurn(late, 'A', { kind: 'pass', turnId: turn(late).turnId }, 12500).ok, false);
  assert.equal(turn(tick(late)).activeId, 'B');
  assert.equal(turn(tick(r)).activeId, 'B');

  const timed = accepted(changePresence(open(), 'A', 'disconnected', 28000));
  assert.equal(turn(timed).deadline, auctionTiming.categoryRevealMs + 30000);
  const offlineBeforeTurn = accepted(changePresence(open(fixture(2, 3, 10, null)), 'B', 'disconnected', 2010));
  assert.equal(turn(play(offlineBeforeTurn, 'A', 5000)).deadline, 15000);
});

test('rounds saved before passes existed still play: missing passes read as a full set', () => {
  const r = open(fixture(2));
  for (const seat of r.seats) delete seat.passes;
  const next = play(r, 'A', 2000);
  assert.equal(passesOf(next.seats[0]!), 2);
  assert.equal(passesOf(next.seats[1]!), 3);
});

test('initialization validates and snapshots seats, settings, item order, ratings and passes', () => {
  const input = fixture();
  const r = startRound(input, 100, () => 2);
  assert.equal(r.stage.deadline, 100 + auctionTiming.categoryRevealMs);
  assert.equal(r.initialAnchor, 2);
  assert.deepEqual(passes(r), { A: 3, B: 3, C: 3 });
  assert.equal(queueSize(3, 3), 18);
  input.items[0]!.rating = 100;
  input.settings.budget = 100;
  assert.equal(r.items[0]?.rating, 0);
  assert.equal(r.settings.budget, 10);
  assert.throws(() => startRound({ ...input, seatIds: ['A', 'A', 'C'] }, 0));
  assert.throws(() => startRound({ ...input, items: input.items.slice(0, 8) }, 0));
  input.items[0]!.id = input.items[1]!.id;
  assert.throws(() => startRound(input, 0));
  assert.throws(() => startRound(fixture(), 0, () => -1));
});
