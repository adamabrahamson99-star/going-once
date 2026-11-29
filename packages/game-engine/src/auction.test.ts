import assert from 'node:assert/strict';
import test from 'node:test';
import {
  changePresence, expireDeadline, playTurn, startRound, timerKey,
  type Round, type RoundInput, type Transition,
} from './auction.ts';

function fixture(count = 3, slots = 3, budget = 10, turnSeconds: RoundInput['settings']['turnSeconds'] = 30): RoundInput {
  return {
    roundId: 'round-1',
    settings: { budget, slots, turnSeconds },
    seatIds: Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i)),
    items: Array.from({ length: count * slots }, (_, i) => ({ id: String(i), name: `Item ${i}`, rating: i })),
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

test('A01 ascending bids, permanent passes and clockwise rotation from the original anchor', () => {
  let r = open(fixture(4), 2);
  const initial = r;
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

test('A05 forced award finds the first bankrupt seat clockwise, including a departed seat', () => {
  let r = open(fixture(3, 3, 3));
  r = tick(play(r, 'A', 2000, 3));
  r = tick(play(r, 'B', 3000, 3));
  r = accepted(changePresence(r, 'A', 'departed', 4000));
  r = play(r, 'C', 4000);
  assert.deepEqual(r.awards[2], { itemId: '2', winnerId: 'A', price: 0, reason: 'zero-balance' });
});

test('A06 forced awards choose highest balance and use the rotating anchor for ties', () => {
  let r = open(fixture(), 1);
  r = play(r, 'B', 2000);
  r = play(r, 'C', 2000);
  r = play(r, 'A', 2000);
  assert.deepEqual(r.awards[0], { itemId: '0', winnerId: 'B', price: 0, reason: 'highest-balance' });
  r = tick(r); // C spends, so A and B now have the highest balance.
  r = play(r, 'C', 3000, 4);
  r = play(r, 'A', 3000);
  r = play(r, 'B', 3000);
  r = tick(r);
  r = play(r, 'A', 4000);
  r = play(r, 'B', 4000);
  r = play(r, 'C', 4000);
  assert.deepEqual(r.awards[2], { itemId: '2', winnerId: 'A', price: 0, reason: 'highest-balance' });
});

test('A06 a poorer anchor loses the free allocation to the richest eligible seat', () => {
  let r = play(open(), 'A', 2000);
  r = play(r, 'B', 2000, 4);
  r = play(r, 'C', 2000);
  r = tick(r);
  r = accepted(changePresence(r, 'C', 'departed', 3000));
  r = play(r, 'B', 3000);
  r = play(r, 'A', 3000);
  assert.deepEqual(r.awards[1], { itemId: '1', winnerId: 'C', price: 0, reason: 'highest-balance' });
});

test('A07 bankrupt seats fill exactly once per lot, full seats are skipped and showcase terminates', () => {
  let r = open(fixture(2, 3, 1));
  r = tick(play(r, 'A', 2000, 1));
  r = play(r, 'B', 3000, 1);
  for (let i = 0; i < 4; i++) {
    r = tick(r);
    assert.equal(r.stage.phase, 'AUCTION_RESOLVED');
    assert.equal(r.awards.length, 3 + i);
  }
  assert.deepEqual(r.awards.map(a => a.winnerId), ['A', 'B', 'A', 'B', 'A', 'B']);
  r = tick(r);
  assert.equal(r.stage.phase, 'SHOWCASE');
  assert.equal(r.stage.deadline, null);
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

test('A08 sole solvent seat gets a choice to bid or pass', () => {
  const r = tick(play(open(fixture(2, 3, 2)), 'A', 2000, 2));
  assert.equal(turn(r).activeId, 'B');
  assert.equal(play(r, 'B', 3000, 1).awards[1]?.price, 1);
  assert.equal(play(r, 'B', 3000).awards[1]?.winnerId, 'A');
  assert.equal(play(r, 'B', 3000).seats[1]?.balance, 2);
});

function seeded(seed: number) {
  return (limit: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * limit);
  };
}

test('A09 seeded complete rounds cover every seat count and slot count', () => {
  for (let count = 2; count <= 8; count++) {
    for (let slots = 3; slots <= 10; slots++) {
      for (let trial = 0; trial < 4; trial++) {
        const random = seeded(count * 10000 + slots * 100 + trial);
        const budget = [1, 10, 50, 1000][trial]!;
        const input = fixture(count, slots, budget, trial % 2 === 0 ? null : 30);
        let now = 0;
        let r = startRound(input, now, random);
        let steps = 0;
        while (r.stage.phase !== 'SHOWCASE') {
          assert.ok(++steps <= count * slots * (count + budget + 2) + 2, 'round must terminate');
          if (r.stage.phase !== 'AUCTION_ACTIVE') {
            assert.ok(r.stage.deadline !== null);
            now = r.stage.deadline;
            r = tick(r);
            continue;
          }
          const active = r.seats.find(s => s.id === turn(r).activeId)!;
          const held = r.awards.filter(a => a.winnerId === active.id).length;
          assert.ok(held < slots && active.balance > r.stage.highBid);
          assert.ok(!r.stage.passed.includes(active.id) && active.id !== r.stage.leaderId);
          const choice = random(5);
          if (choice === 0 && r.stage.deadline !== null) {
            now = r.stage.deadline;
            r = tick(r);
          } else if (choice <= 1) {
            r = play(r, active.id, now);
          } else {
            const amount = r.stage.highBid + 1 + random(active.balance - r.stage.highBid);
            r = play(r, active.id, now, amount);
          }
        }
        assert.deepEqual(r.awards.map(a => a.itemId), input.items.map(item => item.id));
        for (const seat of r.seats) {
          const wins = r.awards.filter(a => a.winnerId === seat.id);
          assert.equal(wins.length, slots);
          assert.ok(seat.balance >= 0);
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
  assert.equal(turn(timed).deadline, 32000);
  const offlineBeforeTurn = accepted(changePresence(open(fixture(2, 3, 10, null)), 'B', 'disconnected', 2010));
  assert.equal(turn(play(offlineBeforeTurn, 'A', 5000)).deadline, 15000);
});

test('initialization validates and snapshots seats, settings, item order and ratings', () => {
  const input = fixture();
  const r = startRound(input, 100, () => 2);
  assert.equal(r.stage.deadline, 2100);
  assert.equal(r.initialAnchor, 2);
  input.items[0]!.rating = 100;
  input.settings.budget = 100;
  assert.equal(r.items[0]?.rating, 0);
  assert.equal(r.settings.budget, 10);
  assert.throws(() => startRound({ ...input, seatIds: ['A', 'A', 'C'] }, 0));
  assert.throws(() => startRound({ ...input, items: input.items.slice(1) }, 0));
  input.items[0]!.id = input.items[1]!.id;
  assert.throws(() => startRound(input, 0));
  assert.throws(() => startRound(fixture(), 0, () => -1));
});
