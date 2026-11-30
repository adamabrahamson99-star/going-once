import { randomInt } from 'node:crypto';
import { changePresence, passesOf, type Round } from '@going-once/game-engine';
import { rules, type LobbySettings, type PublicSnapshot } from '@going-once/shared';
import type { Prisma } from '../generated/prisma/client.ts';

export type Tx = Prisma.TransactionClient;
export type Member = {
  id: string;
  sessionId: string;
  name: string;
  avatarId: string;
  seat: number;
  status: 'connected' | 'disconnected' | 'departed';
  disconnectedAt: number | null;
};
export type Game = {
  id: string;
  category: string;
  categoryDescription?: string | null;
  number?: number;
  afterAuction?: 'VOTING' | 'ROUND_RESULTS' | 'GAME_RESULTS';
  ballots?: Record<string, string>;
  totals?: Record<string, number>;
  results?: NonNullable<PublicSnapshot['revealedResults']>;
  round: Round;
  auctionIds: string[];
  roundPlayers: Record<string, string>;
};
export type Room = {
  id: string;
  code: string;
  host: string | null;
  revision: number;
  members: Member[];
  settings: LobbySettings;
  game: Game | null;
  emptySince: number | null;
  endedAt?: number;
};
export const json = (value: unknown) => value as Prisma.InputJsonValue;
export class Rejection extends Error {}
export function reject(code: string): never {
  throw new Rejection(code);
}
export function code() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  return Array.from({ length: 4 }, () => alphabet[randomInt(36)]).join('');
}

export function project(room: Room, now: number, viewerId?: string): PublicSnapshot {
  const game = room.game;
  const round = game?.round;
  const stage = round?.stage;
  const history = (round?.awards ?? []).map((award, i) => ({
    auctionId: game!.auctionIds[i]!,
    itemName: round!.items[i]!.name,
    winnerId: award.winnerId,
    price: award.price,
    reason: award.reason,
  }));
  return {
    revision: room.revision,
    serverTime: now,
    phase: stage?.phase === 'ABANDONED' ? 'ABANDONED' : (game?.afterAuction ?? stage?.phase ?? 'LOBBY'),
    lobby: { id: room.id, code: room.code, hostId: room.host },
    settings: room.settings,
    gameId: game?.id ?? null,
    roundId: round?.roundId ?? null,
    roundIndex: game ? (game.number ?? 1) : null,
    categoryName: game?.category ?? null,
    categoryDescription: game?.categoryDescription ?? null,
    players: room.members.map((m) => ({
      id: m.id,
      name: m.name,
      avatarId: m.avatarId,
      seat: m.seat,
      status: m.status,
      balance: round?.seats.find((s) => s.id === m.id)?.balance ?? null,
      passes: (() => {
        const seat = round?.seats.find((s) => s.id === m.id);
        return seat ? passesOf(seat) : null;
      })(),
      collection: history.filter((entry) => entry.winnerId === m.id),
    })),
    auction:
      stage?.phase === 'AUCTION_ACTIVE'
        ? {
            id: game!.auctionIds[history.length]!,
            itemName: round!.items[history.length]!.name,
            highBid: stage.highBid,
            leaderId: stage.leaderId,
            activePlayerId: stage.activeId,
            turnId: stage.turnId,
            deadline: stage.deadline,
            passedIds: stage.passed,
          }
        : null,
    history,
    voting:
      game?.afterAuction === 'VOTING'
        ? {
            submittedCount: Object.keys(game.ballots ?? {}).length,
            requiredCount: requiredVotes(room),
            mySubmitted: !!viewerId && !!game.ballots?.[viewerId],
          }
        : null,
    revealedResults: game?.results ?? null,
  };
}

/** Votes needed to close voting; 0 means voting is skipped (fewer than 3 players still in the game). */
export function requiredVotes(room: Room) {
  const eligible = room.members.filter((m) => m.status !== 'departed').length;
  return eligible < rules.minVotingPlayers ? 0 : eligible;
}

export function presence(room: Room, member: Member, status: Member['status'], now: number) {
  if (member.status === status || member.status === 'departed') return;
  member.status = status;
  member.disconnectedAt = status === 'disconnected' ? now : null;
  if (room.game) {
    if (status === 'departed' && room.game.afterAuction === 'VOTING') {
      for (const [voter, recipient] of Object.entries(room.game.ballots ?? {})) {
        if (member.id === voter || member.id === recipient) delete room.game.ballots![voter];
      }
    }
    const round = room.game.round;
    if (round.stage.phase === 'SHOWCASE') {
      round.seats.find((s) => s.id === member.id)!.presence = status;
      if (room.game.afterAuction !== 'GAME_RESULTS' && room.members.every((m) => m.status === 'departed'))
        round.stage = { phase: 'ABANDONED', deadline: null };
    } else {
      const result = changePresence(round, member.id, status, now);
      if (result.ok) room.game.round = result.state;
    }
  }
}

export function electHost(room: Room, now: number) {
  const host = room.members.find((m) => m.id === room.host);
  if (host?.status === 'connected') return;
  if (host?.status === 'disconnected' && now < host.disconnectedAt! + 30000) return;
  room.host = room.members.find((m) => m.status === 'connected')?.id ?? null;
}
