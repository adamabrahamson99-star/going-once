import assert from 'node:assert/strict';
import test from 'node:test';
import type { Round } from '@going-once/game-engine';
import { createDefaultLobbySettings } from '@going-once/shared';
import { scoreRound } from './results.ts';
import type { Member, Room } from './model.ts';

// A finished round: three players, one item each, given balances and ballots.
function room(balances: number[], ballots: Record<string, string>, departed: string[] = []): Room {
  const ids = balances.map((_, i) => 'P' + i);
  const members: Member[] = ids.map((id, seat) => ({
    id,
    sessionId: 's' + id,
    name: id,
    avatarId: 'avatar-1',
    seat,
    status: departed.includes(id) ? 'departed' : 'connected',
    disconnectedAt: null,
  }));
  const round: Round = {
    roundId: 'r',
    settings: { budget: 50, slots: 1, turnSeconds: null },
    items: ids.map((id, i) => ({ id: 'i' + i, name: 'Item ' + i, rating: 80 })),
    seats: ids.map((id, i) => ({ id, balance: balances[i]!, presence: 'connected', passes: 3 })),
    initialAnchor: 0,
    revision: 1,
    stage: { phase: 'SHOWCASE', deadline: null },
    awards: ids.map((id, i) => ({ itemId: 'i' + i, winnerId: id, price: 0, reason: 'winning-bid' as const })),
  };
  return {
    id: 'room',
    code: 'ABCD',
    host: 'P0',
    revision: 1,
    members,
    settings: createDefaultLobbySettings(),
    game: { id: 'g', category: 'c', round, auctionIds: [], roundPlayers: {}, ballots, afterAuction: 'VOTING' },
    emptySince: null,
  };
}

test('score = item points + 25 per vote + leftover dollars', () => {
  const result = scoreRound(room([10, 0, 5], { P0: 'P1', P1: 'P0', P2: 'P1' })).players;
  assert.deepEqual(
    result.map((p) => [p.base, p.votes, p.bonus, p.money, p.score]),
    [
      [80, 1, 25, 10, 115],
      [80, 2, 50, 0, 130],
      [80, 0, 0, 5, 85],
    ],
  );
  assert.deepEqual(
    result.map((p) => p.rank),
    [2, 1, 3],
  );
});

test('tied scores share a rank and the next rank is skipped', () => {
  // P0 and P2 each score 80 + 25 (one vote) + $0 = 105 and share 2nd; P1 has 80 + 25 + $25 = 130.
  const tied = scoreRound(room([0, 25, 0], { P0: 'P2', P1: 'P0', P2: 'P1' })).players;
  assert.deepEqual(
    tied.map((p) => p.score),
    [105, 130, 105],
  );
  assert.deepEqual(
    tied.map((p) => p.rank),
    [2, 1, 2],
  );
  const three = scoreRound(room([0, 0, 0], { P0: 'P1', P1: 'P2', P2: 'P0' })).players;
  assert.deepEqual(
    three.map((p) => p.rank),
    [1, 1, 1],
  );
});

test('with fewer than 3 players left, votes are ignored and departed players are unranked', () => {
  const result = scoreRound(room([4, 6, 9], { P0: 'P1', P1: 'P0' }, ['P2', 'P1'])).players;
  assert.ok(result.every((p) => p.votes === 0 && p.bonus === 0));
  assert.deepEqual(
    result.map((p) => p.score),
    [84, 86, 89],
  );
  assert.deepEqual(
    result.map((p) => p.rank),
    [1, null, null],
  );
});
