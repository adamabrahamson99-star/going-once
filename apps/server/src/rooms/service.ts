import { randomUUID } from 'node:crypto';
import { expireDeadline, playTurn, timerKey } from '@going-once/game-engine';
import {
  createDefaultLobbySettings,
  payloads,
  type Ack,
  type Command,
  type Envelope,
} from '@going-once/shared';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { reveal } from './results.ts';
import { beginGame, nextRound } from './game.ts';
import {
  code,
  electHost,
  requiredVotes,
  json,
  presence,
  reject,
  Rejection,
  type Room,
  type Tx,
} from './model.ts';
import { loadRoom, removeExpiredRoom, saveRoom } from './store.ts';

const forfeitureMs = 120000;
export const defaultRetention = { idleMs: 30 * 60000, recoveryMs: 24 * 60 * 60000 };

export function nextDeadline(room: Room, retention = defaultRetention): number | null {
  const dates: number[] = [];
  if (room.endedAt !== undefined) dates.push(room.endedAt + retention.recoveryMs);
  if (room.game?.round.stage.phase === 'ABANDONED')
    return room.endedAt === undefined ? null : room.endedAt + retention.recoveryMs;
  const deadline = room.game?.round.stage.deadline;
  if (deadline != null) dates.push(deadline);
  for (const m of room.members) {
    if (m.disconnectedAt === null) continue;
    if (m.id === room.host) dates.push(m.disconnectedAt + 30000);
    if (room.game && room.game.afterAuction !== 'GAME_RESULTS') dates.push(m.disconnectedAt + forfeitureMs);
  }
  if (!room.game && room.emptySince !== null) dates.push(room.emptySince + retention.idleMs);
  return dates.length ? Math.min(...dates) : null;
}

// Advance elapsed deadlines under the same row lock used for player commands.
function maintain(room: Room, now: number) {
  if (room.game?.round.stage.phase === 'ABANDONED') return;
  electHost(room, now);
  const game = room.game;
  if (!game || game.afterAuction === 'GAME_RESULTS') return;
  function advanceThrough(cutoff: number) {
    const round = game!.round;
    if (round.stage.deadline !== null && round.stage.deadline <= cutoff) {
      const result = expireDeadline(round, timerKey(round), now);
      if (result.ok) game!.round = result.state;
    }
  }
  // After downtime, honor a winning bid whose challenge deadline expired before
  // the seats forfeited. A newly presented turn gets its full time from recovery.
  const departures = room.members
    .filter((m) => m.disconnectedAt !== null && m.disconnectedAt + forfeitureMs <= now)
    .sort((a, b) => a.disconnectedAt! - b.disconnectedAt!);
  for (const member of departures) {
    advanceThrough(member.disconnectedAt! + forfeitureMs);
    presence(room, member, 'departed', now);
  }
  advanceThrough(now);
}

function addSeat(room: Room, sessionId: string, profile: { name: string; avatarId: string }) {
  const member = {
    ...profile,
    id: randomUUID(),
    sessionId,
    seat: (room.members.at(-1)?.seat ?? -1) + 1,
    status: 'connected' as const,
    disconnectedAt: null,
  };
  room.members.push(member);
  return member;
}

async function apply(tx: Tx, room: Room, sessionId: string, event: Command, e: Envelope, now: number) {
  const actor = room.members.find((m) => m.sessionId === sessionId);
  if (event === 'lobby:join') {
    const { name, avatarId } = payloads[event].parse(e.payload);
    if (actor?.status === 'connected') return;
    if (room.game) reject('INVALID_PHASE');
    if (room.members.length >= 8) reject('LOBBY_FULL');
    addSeat(room, sessionId, { name, avatarId });
    electHost(room, now);
    return;
  }
  if (!actor || actor.status !== 'connected') reject('UNAUTHORIZED');
  if (event === 'state:sync' || event === 'session:resume') return;
  if (e.revision !== undefined && e.revision !== room.revision) reject('STALE_ACTION');
  if (event === 'lobby:leave') {
    if (room.game) presence(room, actor, 'departed', now);
    else room.members = room.members.filter((m) => m !== actor);
    electHost(room, now);
    return;
  }
  if (event === 'auction:pass' || event === 'auction:bid') {
    const game = room.game;
    if (!game || game.round.stage.phase !== 'AUCTION_ACTIVE') reject('INVALID_PHASE');
    const i = game.round.awards.length;
    if (
      e.gameId !== game.id ||
      e.roundId !== game.round.roundId ||
      e.auctionId !== game.auctionIds[i] ||
      e.turnId !== game.round.stage.turnId
    )
      reject('STALE_ACTION');
    const cmd =
      event === 'auction:bid'
        ? { kind: 'bid', ...payloads[event].parse(e.payload), turnId: e.turnId }
        : { kind: 'pass', turnId: e.turnId };
    const result = playTurn(game.round, actor.id, cmd, now);
    if (!result.ok) reject(result.error);
    // A $0 claim by a broke player is not a bid; the auction row records its $0 price.
    if (cmd.kind === 'bid' && 'amount' in cmd && cmd.amount > 0) {
      await tx.bid.create({
        data: {
          auctionId: game.auctionIds[i]!,
          playerId: game.roundPlayers[actor.id]!,
          amount: cmd.amount,
          actionId: e.actionId,
        },
      });
    }
    game.round = result.state;
    return;
  }
  const game = room.game;
  if (event === 'vote:submit') {
    if (!game || game.afterAuction !== 'VOTING') reject('INVALID_PHASE');
    if (e.gameId !== game.id || e.roundId !== game.round.roundId) reject('STALE_ACTION');
    if (game.ballots?.[actor.id]) reject('ALREADY_VOTED');
    const { targetPlayerId } = payloads[event].parse(e.payload);
    if (
      targetPlayerId === actor.id ||
      !room.members.some((m) => m.id === targetPlayerId && m.status !== 'departed')
    )
      reject('INVALID_TARGET');
    game.ballots![actor.id] = targetPlayerId;
    return;
  }
  if (actor.id !== room.host) reject('NOT_HOST');
  if (game && ['voting:open', 'round:reveal', 'round:start', 'game:rematch'].includes(event)) {
    if (e.gameId !== game.id || e.roundId !== game.round.roundId) reject('STALE_ACTION');
    if (game.round.stage.phase !== 'SHOWCASE') reject('INVALID_PHASE');
    switch (event) {
      case 'voting:open':
        if (game.afterAuction || !requiredVotes(room)) reject('INVALID_PHASE');
        game.afterAuction = 'VOTING';
        game.ballots = {};
        return;
      case 'round:reveal':
        if (game.results) reject('INVALID_PHASE');
        {
          // Voting is required with 3+ players still in the game; fewer skip it (no vote points).
          const need = requiredVotes(room);
          if (need && (game.afterAuction !== 'VOTING' || need !== Object.keys(game.ballots ?? {}).length))
            reject('VOTING_INCOMPLETE');
        }
        await reveal(tx, room, now);
        return;
      case 'round:start':
        if (game.afterAuction !== 'ROUND_RESULTS') reject('INVALID_PHASE');
        await nextRound(tx, room, now);
        return;
      case 'game:rematch':
        if (game.afterAuction !== 'GAME_RESULTS') reject('INVALID_PHASE');
        room.members = room.members.filter((m) => m.status === 'connected');
        room.game = null;
        delete room.endedAt;
        return;
    }
  }
  if (room.game) reject('INVALID_PHASE');
  switch (event) {
    case 'lobby:updateSettings':
      room.settings = payloads[event].parse(e.payload);
      return;
    case 'lobby:kick': {
      const { targetPlayerId } = payloads[event].parse(e.payload);
      if (targetPlayerId === actor.id || !room.members.some((m) => m.id === targetPlayerId))
        reject('UNAUTHORIZED');
      room.members = room.members.filter((m) => m.id !== targetPlayerId);
      return;
    }
    case 'game:start':
      await beginGame(tx, room, now);
      return;
    default:
      reject('INVALID_PHASE');
  }
}

type Outcome = { ack: Ack; room: Room | null; sync?: boolean };
export class Rooms {
  db: PrismaClient;
  clock: () => number;
  retention: typeof defaultRetention;
  constructor(db: PrismaClient, clock: () => number, retention = defaultRetention) {
    this.db = db;
    this.clock = clock;
    this.retention = retention;
  }

  async command(sessionId: string, event: Command, e: Envelope): Promise<Outcome> {
    return this.db.$transaction(async (tx) => {
      // Lock order: session then lobby. The session lock also covers create and join retries.
      const sessions = await tx.$queryRaw<
        { expiresAt: Date }[]
      >`SELECT "expiresAt" FROM "GuestSession" WHERE id = ${sessionId}::uuid FOR UPDATE`;
      if (!sessions[0] || sessions[0].expiresAt.getTime() <= this.clock()) reject('UNAUTHORIZED');
      const receiptKey = { sessionId, actionId: e.actionId };
      const receipt = await tx.actionReceipt.findUnique({ where: { sessionId_actionId: receiptKey } });
      if (receipt) return { ack: receipt.response as unknown as Ack, room: null };
      let room: Room | null = null;
      let ack: Ack;
      let sync = false;
      try {
        const validation = payloads[event].safeParse(e.payload);
        if (!validation.success) {
          if (event === 'lobby:join' && validation.error.issues.some((issue) => issue.path[0] === 'code'))
            reject('INVALID_CODE');
          reject(event === 'auction:bid' ? 'INVALID_BID' : 'INVALID_INPUT');
        }
        if (event === 'lobby:create') {
          const profile = payloads[event].parse(e.payload);
          room = {
            id: randomUUID(),
            code: code(),
            host: null,
            revision: 0,
            members: [],
            settings: createDefaultLobbySettings(),
            game: null,
            emptySince: null,
          };
          for (;;) {
            const inserted = await tx.lobby.createMany({
              data: {
                id: room.id,
                code: room.code,
                status: 'LOBBY',
                settings: json(room.settings),
                snapshot: json(room),
              },
              skipDuplicates: true,
            });
            if (inserted.count) break;
            room.code = code();
            room.id = randomUUID();
          }
          room.host = addSeat(room, sessionId, profile).id;
          await saveRoom(tx, room, null, this.clock());
        } else {
          let id = e.lobbyId;
          if (event === 'lobby:join') {
            const join = payloads[event].parse(e.payload);
            id = (await tx.lobby.findUnique({ where: { code: join.code }, select: { id: true } }))?.id;
          }
          if (!id) reject(event === 'lobby:join' ? 'INVALID_CODE' : 'UNAUTHORIZED');
          room = await loadRoom(tx, id);
          if (!room) reject(event === 'lobby:join' ? 'INVALID_CODE' : 'UNAUTHORIZED');
          const now = this.clock();
          if (!room.game && room.emptySince !== null && now >= room.emptySince + this.retention.idleMs)
            reject('INVALID_CODE');
          const due = nextDeadline(room, this.retention);
          if (due !== null && now >= due) {
            const before = structuredClone(room);
            maintain(room, now);
            await saveRoom(tx, room, before, now);
          }
          const previous = structuredClone(room);
          await apply(tx, room, sessionId, event, e, now);
          sync = event === 'session:resume' || event === 'state:sync';
          if (!sync) await saveRoom(tx, room, previous, now);
        }
        ack = { ok: true, actionId: e.actionId, revision: room.revision, lobbyId: room.id };
        const seat = room.members.find((m) => m.sessionId === sessionId && m.status === 'connected');
        if (seat) ack.playerId = seat.id;
      } catch (error) {
        if (!(error instanceof Rejection)) throw error;
        const member = room?.members.some((m) => m.sessionId === sessionId);
        ack = {
          ok: false,
          actionId: e.actionId,
          revision: member ? room!.revision : 0,
          errorCode: error.message,
        };
      }
      if (!sync)
        await tx.actionReceipt.create({
          data: { ...receiptKey, revision: ack.revision, response: json(ack) },
        });
      return { ack, room, sync };
    });
  }

  async update(
    id: string,
    event:
      | { kind: 'tick'; revision: number }
      | { kind: 'recovery' }
      | { kind: 'connected' | 'disconnected'; sessionId: string },
  ): Promise<Room | null> {
    return this.db.$transaction(async (tx) => {
      const room = await loadRoom(tx, id);
      if (!room) return null;
      if (event.kind === 'tick' && event.revision !== room.revision) return room;
      const now = this.clock();
      if (
        (!room.game && room.emptySince !== null && now >= room.emptySince + this.retention.idleMs) ||
        (room.endedAt !== undefined && now >= room.endedAt + this.retention.recoveryMs)
      ) {
        await removeExpiredRoom(tx, room);
        return null;
      }
      const before = structuredClone(room);
      maintain(room, now);
      if (event.kind === 'recovery') {
        for (const m of room.members) if (m.status === 'connected') presence(room, m, 'disconnected', now);
      } else if (event.kind !== 'tick') {
        const m = room.members.find((p) => p.sessionId === event.sessionId);
        if (m) presence(room, m, event.kind, now);
      }
      electHost(room, now);
      if (JSON.stringify(before) !== JSON.stringify(room)) await saveRoom(tx, room, before, now);
      return room;
    });
  }
}
