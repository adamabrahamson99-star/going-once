import { rules } from '@going-once/shared';
import { requiredVotes, type Room, type Tx } from './model.ts';

// Score = item points + vote points + leftover money (owner decisions, v2.1).
export function scoreRound(room: Room) {
  const game = room.game!;
  // With fewer than 3 players left, voting is skipped and no vote points are awarded.
  const counted = requiredVotes(room) > 0;
  const players = room.members.map((member) => {
    const items = game.round.awards.flatMap((award, i) => {
      if (award.winnerId !== member.id) return [];
      const { name, rating } = game.round.items[i]!;
      return [{ name, rating }];
    });
    const base = items.reduce((sum, item) => sum + item.rating, 0);
    const votes = counted ? Object.values(game.ballots ?? {}).filter((id) => id === member.id).length : 0;
    const bonus = votes * rules.votePoints;
    const money = (game.round.seats.find((s) => s.id === member.id)?.balance ?? 0) * rules.moneyPoints;
    const score = base + bonus + money;
    return {
      playerId: member.id,
      items,
      base,
      votes,
      bonus,
      money,
      score,
      total: (game.totals?.[member.id] ?? 0) + score,
      eligible: member.status !== 'departed',
    };
  });
  const eligible = players.filter((p) => p.eligible);
  return {
    players: players.map(({ eligible: ranked, ...p }) => ({
      ...p,
      rank: ranked ? 1 + eligible.filter((other) => other.score > p.score).length : null,
      overallRank: ranked ? 1 + eligible.filter((other) => other.total > p.total).length : null,
    })),
  };
}

export async function reveal(tx: Tx, room: Room, now: number) {
  const game = room.game!;
  const results = scoreRound(room);
  const final = (game.number ?? 1) === room.settings.rounds;
  const seats = await tx.gamePlayer.findMany({ where: { gameId: game.id } });
  const ids = new Map(seats.map((s) => [s.memberId, s.id]));
  await tx.roundResult.createMany({
    data: results.players.map((p) => ({
      roundId: game.round.roundId,
      gamePlayerId: ids.get(p.playerId)!,
      baseScore: p.base,
      voteCount: p.votes,
      bonusScore: p.bonus,
      // Includes leftover money, which has no column of its own.
      totalScore: p.score,
      placement: p.rank,
    })),
  });
  if (final) {
    await tx.gameResult.createMany({
      data: results.players.map((p) => ({
        gameId: game.id,
        gamePlayerId: ids.get(p.playerId)!,
        totalScore: p.total,
        placement: p.overallRank,
        winner: p.overallRank === 1,
        forfeited: p.overallRank === null,
      })),
    });
    await tx.game.update({ where: { id: game.id }, data: { status: 'COMPLETED', endedAt: new Date(now) } });
    room.endedAt = now;
  }
  game.results = results;
  game.totals = Object.fromEntries(results.players.map((p) => [p.playerId, p.total]));
  game.afterAuction = final ? 'GAME_RESULTS' : 'ROUND_RESULTS';
}
