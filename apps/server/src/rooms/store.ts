import { type Room, type Tx, json } from './model.ts';
import { saveGame } from './game.ts';

export async function loadRoom(tx: Tx, id: string): Promise<Room | null> {
  const rows = await tx.$queryRaw<
    { snapshot: unknown }[]
  >`SELECT snapshot FROM "Lobby" WHERE id = ${id}::uuid FOR UPDATE`;
  return (rows[0]?.snapshot as Room | undefined) ?? null;
}

export async function saveRoom(tx: Tx, room: Room, prior: Room | null, now: number) {
  room.revision++;
  if (room.game?.round.stage.phase === 'ABANDONED') room.endedAt ??= now;
  room.emptySince = room.members.some((m) => m.status === 'connected') ? null : (room.emptySince ?? now);
  for (const m of room.members) {
    const before = prior?.members.find((p) => p.id === m.id);
    if (!before) {
      await tx.lobbyMember.create({
        data: {
          id: m.id,
          lobbyId: room.id,
          sessionId: m.sessionId,
          displayName: m.name,
          avatarId: m.avatarId,
          seat: m.seat,
          status: m.status,
        },
      });
    } else if (before.status !== m.status) {
      await tx.lobbyMember.update({
        where: { id: m.id },
        data: {
          status: m.status,
          disconnectedAt: m.disconnectedAt === null ? null : new Date(m.disconnectedAt),
        },
      });
      if (room.game && room.game.afterAuction !== 'GAME_RESULTS' && m.status === 'departed') {
        await tx.gamePlayer.updateMany({
          where: { gameId: room.game.id, memberId: m.id },
          data: { forfeitedAt: new Date(now) },
        });
      }
    }
  }
  await tx.lobby.update({
    where: { id: room.id },
    data: {
      hostMemberId: room.host,
      status:
        room.game?.round.stage.phase === 'ABANDONED'
          ? 'ABANDONED'
          : (room.game?.afterAuction ?? room.game?.round.stage.phase ?? 'LOBBY'),
      revision: room.revision,
      settings: json(room.settings),
      snapshot: json(room),
    },
  });
  const removed = prior?.members.filter((p) => !room.members.some((m) => m.id === p.id)) ?? [];
  if (removed.length) {
    const ids = { in: removed.map((m) => m.id) };
    await tx.lobbyMember.deleteMany({ where: { id: ids, gamePlayers: { none: {} } } });
    await tx.lobbyMember.updateMany({
      where: { id: ids },
      data: { status: 'archived', disconnectedAt: null },
    });
  }
  if (room.game) {
    const game = room.game;
    const priorGame = prior?.game?.round.roundId === game.round.roundId ? prior.game : null;
    for (const [voter, target] of Object.entries(priorGame?.ballots ?? {})) {
      if (game.ballots?.[voter] !== target)
        await tx.vote.deleteMany({
          where: { roundId: game.round.roundId, voterId: game.roundPlayers[voter]! },
        });
    }
    for (const [voter, target] of Object.entries(game.ballots ?? {})) {
      if (priorGame?.ballots?.[voter] !== target)
        await tx.vote.create({
          data: {
            roundId: game.round.roundId,
            voterId: game.roundPlayers[voter]!,
            recipientId: game.roundPlayers[target]!,
            status: 'SUBMITTED',
          },
        });
    }
    await saveGame(tx, priorGame, game, now);
  }
}

// The caller holds the lobby lock and has verified expiry. Remove children in FK order.
export async function removeExpiredRoom(tx: Tx, room: Room) {
  {
    const rounds = { round: { game: { lobbyId: room.id } } };
    await tx.collectionEntry.deleteMany({ where: { auction: rounds } });
    await tx.bid.deleteMany({ where: { auction: rounds } });
    await tx.vote.deleteMany({ where: rounds });
    await tx.roundResult.deleteMany({ where: rounds });
    await tx.auction.deleteMany({ where: rounds });
    await tx.roundPlayer.deleteMany({ where: rounds });
    await tx.round.deleteMany({ where: { game: { lobbyId: room.id } } });
    await tx.gameResult.deleteMany({ where: { game: { lobbyId: room.id } } });
    await tx.gamePlayer.deleteMany({ where: { game: { lobbyId: room.id } } });
    await tx.game.deleteMany({ where: { lobbyId: room.id } });
  }
  await tx.lobby.update({ where: { id: room.id }, data: { hostMemberId: null } });
  await tx.lobbyMember.deleteMany({ where: { lobbyId: room.id } });
  await tx.lobby.delete({ where: { id: room.id } });
}
