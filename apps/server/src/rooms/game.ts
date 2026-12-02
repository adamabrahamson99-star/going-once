import { randomInt, randomUUID } from 'node:crypto';
import { queueSize, startRound, type RoundInput } from '@going-once/game-engine';
import { json, reject, type Game, type Room, type Tx } from './model.ts';

function shuffle<T>(items: T[], random: (max: number) => number = randomInt) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

export function draw(items: RoundInput['items'], count: number, random: (max: number) => number = randomInt) {
  if (!Number.isInteger(count) || count < 1 || items.length < count) reject('INELIGIBLE_CONTENT');
  const bands = [
    items.filter((i) => i.rating >= 80),
    items.filter((i) => i.rating >= 50 && i.rating < 80),
    items.filter((i) => i.rating < 50),
  ];
  // Owner decision (v2.1): favor good items so players want to bid. Percent weights for
  // good (80+), medium (50–79) and poor (under 50). Integer numerators avoid rounding ambiguity;
  // equal remainders prefer good, medium, poor.
  const weights = [55, 35, 10];
  const targets = weights.map((w) => w * count);
  const quotas = bands.map((band, i) => Math.min(band.length, Math.floor(targets[i]! / 100)));
  while (quotas.reduce((a, b) => a + b, 0) < count) {
    let best = -1;
    for (let i = 0; i < bands.length; i++) {
      if (quotas[i]! >= bands[i]!.length) continue;
      if (best < 0 || targets[i]! - 100 * quotas[i]! > targets[best]! - 100 * quotas[best]!) best = i;
    }
    quotas[best] = quotas[best]! + 1;
  }
  return shuffle(
    bands.flatMap((band, i) => shuffle(band, random).slice(0, quotas[i])),
    random,
  );
}

export async function beginGame(tx: Tx, room: Room, now: number) {
  const players = room.members.filter((m) => m.status === 'connected');
  if (players.length < 2) reject('NOT_ENOUGH_PLAYERS');
  // One item per slot plus the lobby's three shared unbid-lot passes.
  const count = queueSize(players.length, room.settings.slots);
  const host = players.find((member) => member.id === room.host);
  if (!host) reject('NOT_HOST');
  const grants = await tx.entitlement.findMany({
    where: {
      sessionId: host.sessionId,
      status: 'ACTIVE',
      platform: {
        in: process.env.NODE_ENV === 'test' ? ['apple', 'google', 'sandbox'] : ['apple', 'google'],
      },
    },
    select: { productId: true },
  });
  const categories = await tx.category.findMany({
    where: {
      active: true,
      pack: {
        active: true,
        OR: [{ entitlementKey: null }, { entitlementKey: { in: grants.map((g) => g.productId) } }],
        slug: { in: room.settings.enabledPackSlugs },
      },
    },
    select: {
      id: true,
      name: true,
      description: true,
      items: { where: { active: true }, select: { id: true, name: true, rating: true } },
    },
  });
  const eligible = shuffle(categories.filter((c) => c.items.length >= count));
  if (eligible.length < room.settings.rounds) reject('INELIGIBLE_CONTENT');
  const id = randomUUID();
  await tx.game.create({
    data: { id, lobbyId: room.id, settingsSnapshot: json(room.settings), status: 'ACTIVE' },
  });
  const seats = players.map((m) => ({ id: randomUUID(), gameId: id, memberId: m.id, seat: m.seat }));
  await tx.gamePlayer.createMany({ data: seats });
  room.members = players;
  for (const [i, category] of eligible.slice(0, room.settings.rounds).entries()) {
    const items = draw(category.items, count);
    const roundId = randomUUID();
    await tx.round.create({
      data: {
        id: roundId,
        gameId: id,
        number: i + 1,
        categoryId: category.id,
        categoryNameSnapshot: category.name,
        categoryDescriptionSnapshot: category.description,
        status: i ? 'PENDING' : 'CATEGORY_REVEAL',
        privateQueue: json(items),
      },
    });
    const high = items.filter((item) => item.rating >= 80).length;
    const low = items.filter((item) => item.rating < 50).length;
    console.info('Catalog draw', { roundId, low, medium: items.length - low - high, high });
    if (i > 0) continue;
    await activateRound(tx, room, id, roundId, 1, category.name, category.description, items, seats, now, {});
  }
}

export async function nextRound(tx: Tx, room: Room, now: number) {
  const game = room.game!;
  const number = (game.number ?? 1) + 1;
  const pending = await tx.round.findUniqueOrThrow({ where: { gameId_number: { gameId: game.id, number } } });
  const seats = await tx.gamePlayer.findMany({ where: { gameId: game.id } });
  await activateRound(
    tx,
    room,
    game.id,
    pending.id,
    number,
    pending.categoryNameSnapshot,
    pending.categoryDescriptionSnapshot,
    pending.privateQueue as RoundInput['items'],
    seats,
    now,
    game.totals ?? {},
  );
}

async function activateRound(
  tx: Tx,
  room: Room,
  id: string,
  roundId: string,
  number: number,
  categoryName: string,
  categoryDescription: string | null,
  items: RoundInput['items'],
  seats: { id: string; memberId: string }[],
  now: number,
  totals: Record<string, number>,
) {
  const players = room.members;
  const round = startRound(
    {
      roundId,
      seatIds: players.map((p) => p.id),
      items,
      settings: {
        budget: room.settings.budget,
        slots: room.settings.slots,
        auctionSeconds: room.settings.auctionSeconds,
      },
    },
    now,
  );
  for (const seat of round.seats) seat.presence = players.find((m) => m.id === seat.id)!.status;
  const roundPlayers: Record<string, string> = {};
  await tx.roundPlayer.createMany({
    data: seats.map((s) => {
      const playerId = randomUUID();
      roundPlayers[s.memberId] = playerId;
      return { id: playerId, roundId, gamePlayerId: s.id, balance: room.settings.budget };
    }),
  });
  const auctions = items.map((item, j) => ({
    id: randomUUID(),
    roundId,
    sequence: j + 1,
    itemId: item.id,
    itemNameSnapshot: item.name,
    ratingSnapshot: item.rating,
    status: 'PENDING',
  }));
  await tx.auction.createMany({ data: auctions });
  room.game = {
    id,
    number,
    totals,
    category: categoryName,
    categoryDescription,
    round,
    roundPlayers,
    auctionIds: auctions.map((a) => a.id),
  };
}

export async function saveGame(tx: Tx, previous: Game | null, game: Game, now: number) {
  const { round, roundPlayers, auctionIds } = game;
  const phase = round.stage.phase;
  await tx.round.update({
    where: { id: round.roundId },
    data: {
      status: phase === 'ABANDONED' ? phase : (game.afterAuction ?? phase),
      deadline: round.stage.deadline === null ? null : new Date(round.stage.deadline),
    },
  });
  if (phase === 'ABANDONED' && previous?.round.stage.phase !== phase) {
    await tx.game.update({ where: { id: game.id }, data: { status: phase, endedAt: new Date(now) } });
  }
  for (let i = previous?.round.awards.length ?? 0; i < round.awards.length; i++) {
    const a = round.awards[i]!;
    const auctionId = auctionIds[i]!;
    if (a.winnerId === null) {
      // Every player passed: the lot is tossed and fills nobody's slot.
      await tx.auction.update({ where: { id: auctionId }, data: { reason: a.reason, status: 'TOSSED' } });
      continue;
    }
    const playerId = roundPlayers[a.winnerId]!;
    const item = round.items[i]!;
    await tx.auction.update({
      where: { id: auctionId },
      data: { winnerId: playerId, price: a.price, reason: a.reason, status: 'RESOLVED' },
    });
    await tx.roundPlayer.update({
      where: { id: playerId },
      data: { balance: round.seats.find((s) => s.id === a.winnerId)!.balance },
    });
    await tx.collectionEntry.create({
      data: {
        roundPlayerId: playerId,
        auctionId,
        itemId: item.id,
        slotIndex: round.awards.slice(0, i).filter((prior) => prior.winnerId === a.winnerId).length,
        ratingSnapshot: item.rating,
        price: a.price,
      },
    });
  }
  if (
    (phase === 'LOT_COUNTDOWN' || phase === 'AUCTION_ACTIVE') &&
    (previous?.round.stage.phase === 'CATEGORY_REVEAL' ||
      previous?.round.stage.phase === 'AUCTION_RESOLVED' ||
      previous?.round.awards.length !== round.awards.length)
  ) {
    await tx.auction.update({ where: { id: auctionIds[round.awards.length]! }, data: { status: 'ACTIVE' } });
  }
  if (phase === 'SHOWCASE' && previous?.round.stage.phase !== 'SHOWCASE') {
    // Spare items queued to replace tossed lots that were never needed.
    await tx.auction.updateMany({ where: { roundId: round.roundId, status: 'PENDING' }, data: { status: 'UNUSED' } });
  }
}
