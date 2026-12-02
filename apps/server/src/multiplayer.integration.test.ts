import assert from 'node:assert/strict';
import { restorePurchase, type PurchaseVerifier } from './billing.ts';
import { importCatalog } from './content/import.ts';
import { draw } from './rooms/game.ts';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { PrismaPg } from '@prisma/adapter-pg';
import { io, type Socket } from 'socket.io-client';
import { Server } from 'socket.io';
import { openGuestSocket } from '../../mobile/services/guest-socket.ts';
import {
  catalogSchema,
  createDefaultLobbySettings,
  snapshotSchema,
  type Ack,
  type Command,
  type Envelope,
  type PublicSnapshot,
} from '@going-once/shared';
import { PrismaClient } from './generated/prisma/client.ts';
import { multiplayer } from './multiplayer.ts';
import { auctionTiming } from '@going-once/game-engine';

function database(url: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}
async function until(check: () => boolean | Promise<boolean>) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await wait(15);
  }
  assert.fail('Timed out waiting for committed state');
}

test('multiplayer acceptance on a disposable PostgreSQL database', { timeout: 90000 }, async (t) => {
  const adminUrl = process.env.TEST_DATABASE_URL;
  assert.ok(adminUrl, 'Set TEST_DATABASE_URL to a local PostgreSQL database with CREATEDB permission');
  const name = 'going_once_test_' + randomUUID().replaceAll('-', '');
  const admin = database(adminUrl);
  const url = new URL(adminUrl);
  url.pathname = '/' + name;
  await admin.$executeRawUnsafe('CREATE DATABASE "' + name + '"');
  const db = database(url.href);
  const sockets = new Set<Socket>();
  let runtime: Awaited<ReturnType<typeof multiplayer>> | undefined;
  t.after(async () => {
    for (const socket of sockets) socket.close();
    await runtime?.close();
    await db.$disconnect();
    try {
      await admin.$executeRawUnsafe('DROP DATABASE "' + name + '"');
    } finally {
      await admin.$disconnect();
    }
  });
  const manifest = createRequire(import.meta.url).resolve('prisma/package.json');
  const prismaBin = resolve(dirname(manifest), createRequire(import.meta.url)(manifest).bin.prisma);
  execFileSync(process.execPath, [prismaBin, 'migrate', 'deploy'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { ...process.env, DATABASE_URL: url.href },
    stdio: 'pipe',
  });

  let clock = Date.now();
  let origin = '';
  async function launch() {
    runtime = await multiplayer(db, { clock: () => clock });
    runtime.server.listen(0, '127.0.0.1');
    await once(runtime.server, 'listening');
    const address = runtime.server.address();
    assert.ok(address && typeof address !== 'string');
    origin = 'http://127.0.0.1:' + address.port;
  }
  await launch();
  const allSnapshots: PublicSnapshot[] = [];
  async function connect(token?: string) {
    if (!token) {
      const res = await fetch(origin + '/sessions', { method: 'POST' });
      assert.equal(res.status, 201);
      token = (await res.json()).token as string;
    }
    const socket = io(origin, {
      autoConnect: false,
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    sockets.add(socket);
    const states = new Map<string, PublicSnapshot>();
    const removed: string[] = [];
    let forfeitedLobbyIds: string[] = [];
    socket.onAny((event, data) => {
      assert.ok(['state:snapshot', 'session:ready', 'lobby:removed'].includes(event));
      assert.doesNotMatch(
        JSON.stringify(
          event === 'state:snapshot' && ['GAME_RESULTS', 'ROUND_RESULTS'].includes(data.phase)
            ? { ...data, revealedResults: null }
            : data,
        ),
        /"(rating|privateQueue|token|tokenHash|sessionId|ballots?|targetPlayerId|recipientId|roundPlayers)"\s*:/,
      );
    });
    socket.on('state:snapshot', (data) => {
      const state = snapshotSchema.parse(data);
      states.set(state.lobby.id, state);
      allSnapshots.push(state);
    });
    socket.on('lobby:removed', (m) => removed.push(m.lobbyId));
    const ready = new Promise<void>((resolve, reject) => {
      socket.once('session:ready', (data) => {
        forfeitedLobbyIds = data.forfeitedLobbyIds;
        resolve();
      });
      socket.once('connect_error', reject);
    });
    socket.connect();
    await ready;
    function send(event: Command, payload: unknown, scope: Partial<Envelope> = {}): Promise<Ack> {
      return socket.timeout(4000).emitWithAck(event, { actionId: randomUUID(), payload, ...scope });
    }
    return { socket, states, removed, send, token, forfeitedLobbyIds };
  }
  type Guest = Awaited<ReturnType<typeof connect>>;
  const profile = { name: 'Guest', avatarId: 'avatar-1' };
  async function create(host: Guest) {
    const ack = await host.send('lobby:create', profile);
    assert.ok(ack.ok, ack.errorCode);
    const state = host.states.get(ack.lobbyId!)!;
    assert.match(state.lobby.code, /^[A-Z0-9]{4}$/);
    return state;
  }
  async function join(guest: Guest, state: PublicSnapshot) {
    const ack = await guest.send('lobby:join', { ...profile, code: state.lobby.code.toLowerCase() });
    assert.ok(ack.ok, ack.errorCode);
    return ack.playerId!;
  }
  async function advance(ms: number) {
    clock += ms;
    await runtime!.runDue();
  }
  async function synced(guest: Guest, lobbyId: string) {
    const ack = await guest.send('state:sync', {}, { lobbyId });
    assert.ok(ack.ok, ack.errorCode);
    return guest.states.get(lobbyId)!;
  }

  await t.test('scored workbook packs appear in the lobby and deal a real opening round', async () => {
    const catalog = await db.themePack.findMany({
      where: { active: true },
      include: { categories: { where: { active: true }, include: { _count: { select: { items: { where: { active: true } } } } } } },
    });
    assert.deepEqual(Object.fromEntries(catalog.map(p => [p.name, [
      p.categories.length, p.categories.reduce((sum,c) => sum+c._count.items,0),
    ]])), {Sports:[17,1103], Entertainment:[43,3220], 'Food & Drink':[30,2356]});
    assert.ok(catalog.every(pack => pack.categories.every(category => category.description?.trim())));
    const response = await fetch(origin + '/catalog/packs');
    const body = await response.json();
    for (const pack of catalog) {
      const listed = body.packs.find((p: {slug:string}) => p.slug === pack.slug);
      assert.deepEqual([...listed.categories].sort(), pack.categories.map(c=>c.name).sort());
    }
    const started = await game();
    const state = await synced(started.host, started.lobbyId);
    const round = await db.round.findUniqueOrThrow({where:{id:state.roundId!}});
    const category = await db.category.findUniqueOrThrow({ where: { id: round.categoryId } });
    assert.ok(category.description);
    assert.equal(state.categoryDescription, category.description);
    assert.equal((await synced(started.peer, started.lobbyId)).categoryDescription, category.description);
    assert.ok(Array.isArray(round.privateQueue) && round.privateQueue.length > 0);
    for (const lot of round.privateQueue as {id:string;name:string;rating:number}[]) {
      const item = await db.item.findUniqueOrThrow({where:{id:lot.id}});
      assert.equal(item.contentVersion,'scored-catalog-1');
      assert.equal(lot.name,item.name);
      assert.equal(lot.rating,item.rating);
    }
  });
  // Isolate the synthetic scarcity and import fixtures from the shipped catalog.
  await db.themePack.updateMany({data:{active:false}});
  await db.themePack.update({where:{slug:'sports'},data:{slug:'workbook-sports'}});

  await t.test(
    'M01 / M02 / P02 credentials, capacity, supersession, kick and host authorization',
    async () => {
      const host = await connect();
      const state = await create(host);
      const lobbyId = state.lobby.id;
      const scope = { lobbyId };
      await assert.rejects(connect(state.lobby.code), /UNAUTHORIZED/);
      assert.equal(
        (
          await fetch(origin + '/sessions/resume', {
            method: 'POST',
            headers: { authorization: 'Bearer ' + state.lobby.code },
          })
        ).status,
        401,
      );
      assert.equal(
        (
          await fetch(origin + '/sessions/resume', {
            method: 'POST',
            headers: { authorization: 'Bearer ' + host.token },
          })
        ).status,
        200,
      );
      assert.equal(await db.guestSession.count({ where: { tokenHash: host.token } }), 0);
      const guest = await connect();
      assert.equal((await guest.send('lobby:join', { ...profile, code: '00000!' })).ok, false);
      const badCode = state.lobby.code === 'ZZZZ' ? 'YYYY' : 'ZZZZ';
      assert.equal((await guest.send('lobby:join', { ...profile, code: badCode })).errorCode, 'INVALID_CODE');
      assert.equal(
        (await guest.send('lobby:join', { ...profile, code: state.lobby.code, playerId: state.lobby.hostId }))
          .ok,
        false,
      );
      const seatId = await join(guest, state);
      for (const event of [
        'lobby:updateSettings',
        'lobby:kick',
        'game:start',
        'round:reveal',
        'round:start',
        'game:rematch',
      ] as const) {
        const payload =
          event === 'lobby:updateSettings'
            ? state.settings
            : event === 'lobby:kick'
              ? { targetPlayerId: state.lobby.hostId }
              : {};
        assert.equal((await guest.send(event, payload, scope)).errorCode, 'NOT_HOST');
      }
      const second = await connect(guest.token);
      await until(() => !guest.socket.connected);
      assert.equal(second.states.get(lobbyId)?.players.find((p) => p.id === seatId)?.status, 'connected');
      assert.equal((await host.send('game:start', {}, scope)).errorCode, 'INELIGIBLE_CONTENT');
      for (let i = 0; i < 5; i++) await join(await connect(), state);
      const [a, b] = await Promise.all([connect(), connect()]);
      const finalSeat = await Promise.all(
        [a, b].map((g) => g.send('lobby:join', { ...profile, code: state.lobby.code })),
      );
      assert.equal(finalSeat.filter((x) => x.ok).length, 1);
      assert.equal(finalSeat.find((x) => !x.ok)?.errorCode, 'LOBBY_FULL');
      assert.ok((await host.send('lobby:kick', { targetPlayerId: seatId }, scope)).ok);
      await until(() => second.removed.includes(lobbyId));
      assert.equal((await second.send('state:sync', {}, scope)).errorCode, 'UNAUTHORIZED');
      assert.equal((await synced(host, lobbyId)).players.length, 7);
    },
  );

  await t.test('rate limiting and expired credentials on REST and Socket.IO', async () => {
    const guest = await connect();
    for (let i = 0; i < 30; i++) {
      const result = await guest.send('lobby:join', { ...profile, code: 'INVALID' });
      assert.equal(result.errorCode, 'INVALID_CODE');
    }
    assert.equal((await guest.send('lobby:join', { ...profile, code: 'INVALID' })).errorCode, 'RATE_LIMITED');
    await db.guestSession.update({
      where: { tokenHash: createHash('sha256').update(guest.token).digest('hex') },
      data: { expiresAt: new Date(clock - 1) },
    });
    const resume = await fetch(origin + '/sessions/resume', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + guest.token },
    });
    assert.equal(resume.status, 401);
    await assert.rejects(connect(guest.token), /UNAUTHORIZED/);
  });
  await t.test(
    'M03 host migration, oldest eligible seat, explicit exit and no automatic reclaim',
    async () => {
      const host = await connect();
      const first = await connect();
      const second = await connect();
      const state = await create(host);
      const id = state.lobby.id;
      const firstId = await join(first, state);
      const secondId = await join(second, state);
      host.socket.disconnect();
      await until(
        () =>
          first.states.get(id)?.players.find((p) => p.id === state.lobby.hostId)?.status === 'disconnected',
      );
      await advance(29999);
      assert.equal((await synced(first, id)).lobby.hostId, state.lobby.hostId);
      await advance(1);
      assert.equal((await synced(first, id)).lobby.hostId, firstId);
      const resumed = await connect(host.token);
      assert.equal(resumed.states.get(id)?.lobby.hostId, firstId);
      const leave = await first.send('lobby:leave', {}, { lobbyId: id });
      assert.ok(leave.ok);
      assert.equal((await synced(second, id)).lobby.hostId, state.lobby.hostId);
      await resumed.send('lobby:leave', {}, { lobbyId: id });
      assert.equal((await synced(second, id)).lobby.hostId, secondId);
    },
  );

  const pack = await db.themePack.create({ data: { slug: 'sports', name: 'Synthetic test pack' } });
  const category = await db.category.create({
    data: { packId: pack.id, slug: 'fixture', name: 'Fixture category' },
  });
  await db.item.createMany({
    data: Array.from({ length: 24 }, (_, i) => ({
      categoryId: category.id,
      name: 'PRIVATE-LOT-' + i,
      normalizedName: 'fixture-' + i,
      rating: (i * 37) % 101,
      contentVersion: 'TEST-ONLY',
    })),
  });
  async function game(auctionSeconds: 10 | 15 | 20 | 30 = 15) {
    const host = await connect();
    const peer = await connect();
    const state = await create(host);
    const lobbyId = state.lobby.id;
    const peerId = await join(peer, state);
    const settings = { ...createDefaultLobbySettings(), slots: 3 as const, budget: 10 as const, auctionSeconds };
    assert.ok((await host.send('lobby:updateSettings', settings, { lobbyId })).ok);
    const start = await host.send('game:start', {}, { lobbyId });
    assert.ok(start.ok, start.errorCode);
    return { host, peer, lobbyId, peerId, hostId: state.lobby.hostId!, settings };
  }
  // Pick any player who can make the next simultaneous bid. Tests settle immediately after it.
  function autoBid(state: PublicSnapshot): [string, number] {
    const a = state.auction!;
    const bidder = state.players.find(
      (player) =>
        player.status === 'connected' &&
        player.collection.length < state.settings.slots &&
        !a.droppedOutIds.includes(player.id) &&
        player.id !== a.highestBidderId &&
        ((player.balance ?? 0) > a.highBid || (a.highestBidderId === null && player.balance === 0)),
    );
    assert.ok(bidder, 'expected a player able to bid');
    return [bidder.id, bidder.balance === 0 ? 0 : a.highBid + 1];
  }
  function auctionScope(state: PublicSnapshot) {
    return {
      lobbyId: state.lobby.id,
      gameId: state.gameId!,
      roundId: state.roundId!,
      auctionId: state.auction!.id,
    };
  }

  await t.test('C01 balanced and sparse draws are unique and honor remainder priority', () => {
    const items = Array.from({ length: 30 }, (_, i) => ({
      id: String(i),
      name: String(i),
      rating: [10, 60, 90][i % 3]!,
    }));
    const picks = draw(items, 5, () => 0);
    assert.deepEqual(
      [10, 60, 90].map((r) => picks.filter((i) => i.rating === r).length),
      [0, 2, 3],
    );
    const sparse = draw(
      items.filter((i) => i.rating !== 60),
      17,
      () => 0,
    );
    assert.equal(new Set(sparse.map((i) => i.id)).size, 17);
  });
  await t.test('C02 rejects too few distinct categories', async () => {
    const host = await connect(),
      peer = await connect(),
      room = await create(host);
    await join(peer, room);
    const scope = { lobbyId: room.lobby.id };
    assert.ok((await host.send('lobby:updateSettings', { ...room.settings, rounds: 2 }, scope)).ok);
    assert.equal((await host.send('game:start', {}, scope)).errorCode, 'INELIGIBLE_CONTENT');
  });
  await t.test('catalog endpoint lists playable pack and category names, never items', async () => {
    const tiny = await db.category.create({ data: { packId: pack.id, slug: 'tiny', name: 'Too small' } });
    await db.item.create({
      data: { categoryId: tiny.id, name: 'Lonely', normalizedName: 'lonely', rating: 10, contentVersion: 'test' },
    });
    const res = await fetch(origin + '/catalog/packs');
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.doesNotMatch(text, /rating|PRIVATE-LOT|Lonely|items/);
    const body = catalogSchema.parse(JSON.parse(text));
    const sports = body.packs.find((p) => p.slug === 'sports');
    assert.deepEqual(sports, { slug: 'sports', name: pack.name, paid: false, categories: [category.name] });
  });
  await t.test('C03 transactional import, dry run and frozen queues through a two-client round', async () => {
    const g = await game();
    const state = await synced(g.host, g.lobbyId);
    const where = { id: state.roundId! };
    const before = await db.round.findUniqueOrThrow({ where });
    const selected = before.privateQueue as { id: string }[];
    const original = await db.item.findUniqueOrThrow({ where: { id: selected[0]!.id } });
    const row = { id: original.id, name: 'Updated fixture', rating: 99, active: false };
    const file = JSON.stringify({
      packs: [
        {
          slug: 'sports',
          name: pack.name,
          active: true,
          categories: [{ slug: 'fixture', name: category.name, active: true, items: [row] }],
        },
      ],
    });
    await importCatalog(db, file, 'json', 'test-v2', true);
    assert.equal((await db.item.findUniqueOrThrow({ where: { id: row.id } })).name, original.name);
    const csv =
      'pack_slug,category_slug,item_id,item_name,rating,active\nsports,fixture,' +
      row.id +
      ',Updated fixture,99,false';
    await assert.rejects(
      importCatalog(db, csv + '\nsports,missing,' + randomUUID() + ',Second,50,true', 'csv', 'broken'),
    );
    assert.equal((await db.item.findUniqueOrThrow({ where: { id: row.id } })).name, original.name);
    await assert.rejects(
      importCatalog(
        db,
        csv + '\nsports,fixture,' + randomUUID() + ', updated   FIXTURE ,50,true',
        'csv',
        'duplicate',
      ),
    );
    await importCatalog(db, csv, 'csv', 'test-v2');
    assert.deepEqual((await db.round.findUniqueOrThrow({ where })).privateQueue, before.privateQueue);
    assert.equal(await db.item.count({ where: { categoryId: category.id } }), 24);
    await advance(auctionTiming.categoryRevealMs);
    await advance(auctionTiming.lotCountdownMs);
    let current = await synced(g.host, g.lobbyId);
    const tossedId = current.auction!.id;
    assert.ok((await g.host.send('auction:dropOut', {}, auctionScope(current))).ok);
    current = await synced(g.host, g.lobbyId);
    assert.ok((await g.peer.send('auction:dropOut', {}, auctionScope(current))).ok);
    current = await synced(g.host, g.lobbyId);
    assert.deepEqual(
      current.history.map((h) => [h.winnerId, h.reason]),
      [[null, 'tossed']],
      'when every player drops out before a bid the item is tossed',
    );
    assert.equal(current.lotPassesRemaining, 2);
    assert.equal((await db.auction.findUniqueOrThrow({ where: { id: tossedId } })).status, 'TOSSED');
    assert.equal(await db.collectionEntry.count({ where: { auctionId: tossedId } }), 0);
    await advance(1000);
    current = await synced(g.host, g.lobbyId);
    while (current.phase !== 'SHOWCASE') {
      if (current.phase === 'LOT_COUNTDOWN') await advance(auctionTiming.lotCountdownMs);
      else if (current.phase === 'AUCTION_ACTIVE' && current.auction?.highestBidderId === null) {
        const [playerId, amount] = autoBid(current);
        const player = playerId === g.hostId ? g.host : g.peer;
        const ack = await player.send('auction:bid', { amount }, auctionScope(current));
        assert.ok(ack.ok, ack.errorCode);
      } else if (current.phase === 'AUCTION_ACTIVE') {
        await advance(current.auction!.deadline! - clock);
      } else await advance(auctionTiming.settlementMs);
      current = await synced(g.host, g.lobbyId);
    }
    assert.ok((await db.auction.count({ where: { roundId: current.roundId!, status: 'UNUSED' } })) > 0);
    for (const client of [g.host, g.peer]) {
      const end = await synced(client, g.lobbyId);
      assert.equal(end.phase, 'SHOWCASE');
      assert.deepEqual(
        end.players.map((p) => p.collection.length),
        [3, 3],
      );
    }
  });

  await t.test(
    'M04 / M06 resettable inactivity timer, authenticated resume and duplicate commands',
    async () => {
      const g = await game(10);
      const { lobbyId, host, peer } = g;
      const outsider = await connect();
      assert.equal(
        (await outsider.send('lobby:join', { ...profile, code: host.states.get(lobbyId)!.lobby.code }))
          .errorCode,
        'INVALID_PHASE',
      );
      await advance(auctionTiming.categoryRevealMs);
      await advance(auctionTiming.lotCountdownMs);
      let state = await synced(host, lobbyId);
      assert.equal(state.auction?.deadline, null);
      assert.ok((await host.send('auction:bid', { amount: 2 }, auctionScope(state))).ok);
      state = await synced(peer, lobbyId);
      const firstDeadline = state.auction!.deadline!;
      assert.equal(firstDeadline, clock + 10000);
      await advance(9999);
      assert.ok((await peer.send('auction:bid', { amount: 3 }, auctionScope(state))).ok);
      const reset = await synced(host, lobbyId);
      assert.equal(reset.auction?.deadline, clock + 10000);
      assert.equal(reset.auction?.bidSequence, 2);

      peer.socket.disconnect();
      await until(() => host.states.get(lobbyId)?.players.find((p) => p.id === g.peerId)?.status === 'disconnected');
      const resumed = await connect(peer.token);
      assert.equal(resumed.states.get(lobbyId)?.auction?.deadline, reset.auction?.deadline);
      const env = { ...auctionScope(reset), actionId: randomUUID() };
      const receipts = await Promise.all([
        host.send('auction:bid', { amount: 4 }, env),
        host.send('auction:bid', { amount: 4 }, env),
      ]);
      assert.ok(receipts[0]!.ok);
      assert.deepEqual(receipts[0], receipts[1]);
      assert.equal(await db.bid.count({ where: { actionId: env.actionId } }), 1);
      const latest = await synced(host, lobbyId);
      assert.equal(latest.auction?.deadline, clock + 10000);
      await advance(10000);
      const settled = await synced(host, lobbyId);
      assert.equal(settled.history.length, 1);
      assert.equal(settled.history[0]?.winnerId, g.hostId);
      assert.equal(settled.players.find((p) => p.id === g.hostId)?.balance, 6);
      assert.equal(await db.collectionEntry.count({ where: { auctionId: env.auctionId } }), 1);
      assert.equal((await host.send('lobby:leave', {}, { lobbyId, revision: 0 })).errorCode, 'STALE_ACTION');
    },
  );

  await t.test(
    'M05 restart midlot catches an expired deadline with one charge and durable receipts',
    async () => {
      const g = await game(30);
      await advance(auctionTiming.categoryRevealMs);
      await advance(auctionTiming.lotCountdownMs);
      const state = await synced(g.host, g.lobbyId);
      const bidder = g.host;
      const scope = { ...auctionScope(state), actionId: randomUUID() };
      const bid = await bidder.send('auction:bid', { amount: 2 }, scope);
      assert.ok(bid.ok);
      const before = await synced(bidder, g.lobbyId);
      assert.equal(before.auction?.deadline, clock + 30000);
      await runtime!.close();
      runtime = undefined;
      clock += 30500;
      await launch();
      const recovered = await connect(bidder.token);
      const current = recovered.states.get(g.lobbyId)!;
      assert.equal(current.history.length, 1);
      assert.equal(current.history[0]?.price, 2);
      assert.equal(current.players.find((p) => p.id === g.hostId)?.balance, 8);
      assert.deepEqual(await recovered.send('auction:bid', { amount: 2 }, scope), bid);
      await Promise.all([runtime!.runDue(), runtime!.runDue()]);
      assert.equal(await db.collectionEntry.count({ where: { auctionId: scope.auctionId } }), 1);
      const persisted = await db.auction.findUniqueOrThrow({
        where: { id: scope.auctionId },
        include: { winner: true },
      });
      assert.equal(persisted.price, 2);
      assert.equal(persisted.winner?.balance, 8);
    },
  );

  await t.test('an overdue inactivity deadline settles before later permanent departures', async () => {
    const g = await game(10);
    await advance(auctionTiming.categoryRevealMs);
    await advance(auctionTiming.lotCountdownMs);
    const state = await synced(g.host, g.lobbyId);
    const scope = auctionScope(state);
    assert.ok((await g.host.send('auction:bid', { amount: 2 }, scope)).ok);
    g.host.socket.disconnect();
    g.peer.socket.disconnect();
    await until(
      async () =>
        (await db.lobbyMember.count({ where: { lobbyId: g.lobbyId, status: 'disconnected' } })) === 2,
    );
    await advance(120001);
    assert.equal((await db.lobby.findUniqueOrThrow({ where: { id: g.lobbyId } })).status, 'ABANDONED');
    assert.equal((await db.auction.findUniqueOrThrow({ where: { id: scope.auctionId } })).price, 2);
    assert.equal(await db.collectionEntry.count({ where: { auctionId: scope.auctionId } }), 1);
  });

  await t.test(
    'V01-V04 and S01-S03: mandatory ballots, tied scores, three rounds, forfeits and rematch',
    async () => {
      const theme = await db.themePack.create({ data: { slug: 'scores', name: 'Scores' } });
      for (let i = 0; i < 3; i++) {
        const c = await db.category.create({
          data: { packId: theme.id, slug: 'scores-' + i, name: 'Scores ' + i },
        });
        await db.item.createMany({
          data: Array.from({ length: 18 }, (_, j) => ({
            categoryId: c.id,
            name: 'Item ' + j,
            normalizedName: 'item ' + j,
            rating: 50,
            contentVersion: 'test',
          })),
        });
      }
      const host = await connect(),
        third = await connect();
      let peer = await connect();
      const lobby = await create(host),
        lobbyId = lobby.lobby.id,
        h = lobby.lobby.hostId!;
      const p = await join(peer, lobby),
        q = await join(third, lobby);
      const clients = new Map([
        [h, host],
        [p, peer],
        [q, third],
      ]);
      const settings = {
        ...lobby.settings,
        rounds: 3,
        slots: 3,
        auctionSeconds: 10,
        enabledPackSlugs: ['scores'],
      };
      async function ok(client: Guest, event: Command, payload: unknown = {}, scope: Partial<Envelope> = {}) {
        const ack = await client.send(event, payload, { lobbyId, ...scope });
        assert.ok(ack.ok, ack.errorCode);
      }
      async function finishAuction() {
        // Start each round in a fresh rate-limit minute.
        await advance(62000);
        let current = await synced(host, lobbyId);
        while (current.phase !== 'SHOWCASE') {
          if (current.phase === 'CATEGORY_REVEAL') await advance(auctionTiming.categoryRevealMs);
          else if (current.phase === 'LOT_COUNTDOWN') await advance(auctionTiming.lotCountdownMs);
          else if (current.phase === 'AUCTION_ACTIVE' && current.auction?.highestBidderId === null) {
            const [playerId, amount] = autoBid(current);
            await ok(clients.get(playerId)!, 'auction:bid', { amount }, auctionScope(current));
          } else if (current.phase === 'AUCTION_ACTIVE') await advance(current.auction!.deadline! - clock);
          else {
            assert.equal(current.phase, 'AUCTION_RESOLVED');
            await advance(auctionTiming.settlementMs);
          }
          current = await synced(host, lobbyId);
        }
        balances = new Map(current.players.map((m) => [m.id, m.balance ?? 0]));
        return { gameId: current.gameId!, roundId: current.roundId! };
      }
      let balances = new Map<string, number>();
      const totals = new Map<string, number>();
      // Score = item points + 25 per vote + leftover dollars; ranks use competition ranking.
      function checkScores(result: NonNullable<PublicSnapshot['revealedResults']>['players']) {
        for (const row of result) {
          // Every item is worth 50. A player who left before this round received no items.
          assert.equal(row.base, row.items.length * 50);
          assert.ok(row.items.length === 3 || (row.items.length === 0 && row.rank === null));
          assert.equal(row.money, balances.get(row.playerId));
          assert.equal(row.bonus, row.votes * 25);
          assert.equal(row.score, row.base + row.bonus + row.money);
          totals.set(row.playerId, (totals.get(row.playerId) ?? 0) + row.score);
          assert.equal(row.total, totals.get(row.playerId));
        }
        const ranked = result.filter((r) => r.rank !== null);
        for (const row of ranked) assert.equal(row.rank, 1 + ranked.filter((o) => o.score > row.score).length);
      }
      await ok(host, 'lobby:updateSettings', settings);
      await ok(host, 'game:start');
      const categories = new Set<string>();
      let firstRound = '';
      let historical: unknown;
      for (let n = 1; n <= 3; n++) {
        const start = await synced(host, lobbyId);
        assert.equal(start.roundIndex, n);
        categories.add(start.categoryName!);
        assert.equal(start.history.length, 0);
        assert.ok(start.players.every((m) => m.balance === settings.budget));
        assert.equal(start.revealedResults, null);
        const scope = await finishAuction();
        const vote = (client: Guest, targetPlayerId: string) =>
          ok(client, 'vote:submit', { targetPlayerId }, scope);
        if (n < 3) await ok(host, 'voting:open', {}, scope);
        if (n === 1) {
          for (const targetPlayerId of [h, randomUUID()])
            assert.equal(
              (await host.send('vote:submit', { targetPlayerId }, { lobbyId, ...scope })).errorCode,
              'INVALID_TARGET',
            );
          await vote(host, p);
          assert.equal((await synced(peer, lobbyId)).voting?.mySubmitted, false);
          assert.equal((await synced(host, lobbyId)).voting?.mySubmitted, true);
          assert.equal(
            (await host.send('vote:submit', { targetPlayerId: q }, { lobbyId, ...scope })).errorCode,
            'ALREADY_VOTED',
          );
          assert.equal(
            (await host.send('round:reveal', {}, { lobbyId, ...scope })).errorCode,
            'VOTING_INCOMPLETE',
          );
          peer.socket.disconnect();
          await until(
            () => host.states.get(lobbyId)?.players.find((m) => m.id === p)?.status === 'disconnected',
          );
          assert.equal((await synced(host, lobbyId)).voting?.requiredCount, 3);
          peer = await connect(peer.token);
          clients.set(p, peer);
          await vote(peer, h);
          await vote(third, p);
        } else if (n === 2) {
          await vote(host, q);
          await vote(third, h);
          await ok(third, 'lobby:leave');
          // Two players left: voting is skipped and no vote points count.
          assert.deepEqual((await synced(host, lobbyId)).voting, {
            submittedCount: 0,
            requiredCount: 0,
            mySubmitted: false,
          });
        } else {
          assert.equal(
            (await host.send('voting:open', {}, { lobbyId, ...scope })).errorCode,
            'INVALID_PHASE',
            'two-player games cannot vote',
          );
          await ok(peer, 'lobby:leave');
        }
        await ok(host, 'round:reveal', {}, scope);
        const result = (await synced(host, lobbyId)).revealedResults!.players;
        checkScores(result);
        if (n === 1) {
          assert.deepEqual(
            result.map((r) => r.votes),
            [1, 2, 0],
          );
          firstRound = scope.roundId;
          historical = await db.roundResult.findMany({
            where: { roundId: firstRound },
            orderBy: { gamePlayerId: 'asc' },
          });
        } else if (n === 2) {
          assert.ok(result.every((r) => r.votes === 0));
          assert.equal(result[2]!.rank, null);
        } else {
          assert.deepEqual(
            result.map((r) => r.overallRank),
            [1, null, null],
          );
          assert.deepEqual(
            await db.roundResult.findMany({
              where: { roundId: firstRound },
              orderBy: { gamePlayerId: 'asc' },
            }),
            historical,
          );
        }
        await ok(host, n === 3 ? 'game:rematch' : 'round:start', {}, scope);
      }
      assert.equal(categories.size, 3);
      const rematch = await synced(host, lobbyId);
      assert.equal(rematch.phase, 'LOBBY');
      assert.equal(rematch.players.length, 1);
      const newPeer = await join(peer, rematch);
      clients.set(newPeer, peer);
      await ok(host, 'lobby:updateSettings', { ...settings, rounds: 1 });
      await ok(host, 'game:start');
      const scope = await finishAuction();
      await ok(host, 'round:reveal', {}, scope);
      const final = (await synced(host, lobbyId)).revealedResults!.players;
      assert.ok(final.every((row) => row.votes === 0 && row.score === row.base + row.money));
      assert.equal(
        await db.gameResult.count({ where: { gameId: scope.gameId, winner: true } }),
        final.filter((row) => row.overallRank === 1).length,
      );
    },
  );

  await t.test('P03 sandbox restore, rejection and revocation', async () => {
    const guest = await db.guestSession.create({
      data: { tokenHash: randomUUID(), expiresAt: new Date(clock + 60000) },
    });
    let active = true;
    const provider: PurchaseVerifier = {
      platform: 'sandbox',
      verify: async (receipt) =>
        receipt === 'fixture'
          ? { sessionId: guest.id, productId: 'test-pack', transaction: guest.id, active }
          : null,
    };
    const previous = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      await assert.rejects(restorePurchase(db, guest.id, 'fixture', provider), /Sandbox unavailable/);
      process.env.NODE_ENV = 'test';
      await assert.rejects(restorePurchase(db, guest.id, 'invalid', provider), /Invalid purchase/);
      await Promise.all([1, 2].map(() => restorePurchase(db, guest.id, 'fixture', provider)));
      assert.equal(await db.entitlement.count({ where: { sessionId: guest.id, status: 'ACTIVE' } }), 1);
      active = false;
      assert.equal((await restorePurchase(db, guest.id, 'fixture', provider)).status, 'REVOKED');
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });

  if (process.env.RUN_ROOM_LOAD === '1')
    await t.test('50 eight-seat rooms concurrent bid acknowledgements', async () => {
      const theme = await db.themePack.create({ data: { slug: 'load', name: 'Load fixture' } });
      const cat = await db.category.create({
        data: { packId: theme.id, slug: 'load', name: 'Load category' },
      });
      await db.item.createMany({
        data: Array.from({ length: 48 }, (_, i) => ({
          categoryId: cat.id,
          name: 'Load ' + i,
          normalizedName: 'load ' + i,
          rating: i,
          contentVersion: 'test',
        })),
      });
      const tables: { host: Guest; lobbyId: string; clients: Map<string, Guest> }[] = [];
      for (let i = 0; i < 50; i++) {
        if (i % 2 === 0) await advance(61000);
        const host = await connect(),
          room = await create(host),
          lobbyId = room.lobby.id;
        const clients = new Map([[room.lobby.hostId!, host]]);
        for (let j = 1; j < 8; j++) {
          const guest = await connect();
          clients.set(await join(guest, room), guest);
        }
        assert.ok(
          (
            await host.send(
              'lobby:updateSettings',
              { ...room.settings, slots: 3, auctionSeconds: 10, enabledPackSlugs: ['load'] },
              { lobbyId },
            )
          ).ok,
        );
        tables.push({ host, lobbyId, clients });
      }
      for (const { host, lobbyId } of tables) assert.ok((await host.send('game:start', {}, { lobbyId })).ok);
      await advance(auctionTiming.categoryRevealMs);
      await advance(auctionTiming.lotCountdownMs);
      await until(() => tables.every(({ host, lobbyId }) => host.states.get(lobbyId)?.phase === 'AUCTION_ACTIVE'));
      const actionIds: string[] = [];
      const delays = await Promise.all(
        tables.map(async ({ host, lobbyId, clients }) => {
          const state = host.states.get(lobbyId)!;
          const actionId = randomUUID();
          actionIds.push(actionId);
          const start = performance.now();
          const ack = await clients
            .get(state.lobby.hostId!)!
            .send('auction:bid', { amount: 1 }, { ...auctionScope(state), actionId });
          assert.ok(ack.ok, ack.errorCode);
          return performance.now() - start;
        }),
      );
      assert.equal(await db.bid.count({ where: { actionId: { in: actionIds } } }), 50);
      console.info(
        'Loopback simultaneous opening bids: p95 ms',
        delays.sort((a, b) => a - b)[47]!.toFixed(1),
      );
    });

  await t.test('P01 each public packet exposes only current or already sold item names', async () => {
    assert.ok(allSnapshots.some((s) => s.auction) && allSnapshots.some((s) => s.history.length));
    for (const s of allSnapshots) {
      assert.doesNotMatch(
        JSON.stringify(
          ['GAME_RESULTS', 'ROUND_RESULTS'].includes(s.phase) ? { ...s, revealedResults: null } : s,
        ),
        /"(rating|privateQueue|items|token|tokenHash|sessionId|ballots?|targetPlayerId|recipientId|roundPlayers)"\s*:/,
      );
      const allowed = new Set([...s.history.map((h) => h.itemName), s.auction?.itemName]);
      for (const name of JSON.stringify(s).match(/PRIVATE-LOT-\d+/g) ?? []) assert.ok(allowed.has(name));
    }
    const hidden = await db.auction.count({ where: { status: 'PENDING' } });
    assert.ok(hidden > 0);
  });

  await t.test('120-second forfeiture, abandonment and configurable room retention', async () => {
    const g = await game();
    g.peer.socket.disconnect();
    await until(
      () => g.host.states.get(g.lobbyId)?.players.find((p) => p.id === g.peerId)?.status === 'disconnected',
    );
    await advance(120000);
    const resumed = await connect(g.peer.token);
    assert.ok(resumed.forfeitedLobbyIds.includes(g.lobbyId));
    assert.equal(resumed.states.has(g.lobbyId), false);
    assert.equal(
      (await synced(g.host, g.lobbyId)).players.find((p) => p.id === g.peerId)?.status,
      'departed',
    );
    assert.ok((await g.host.send('lobby:leave', {}, { lobbyId: g.lobbyId })).ok);
    assert.equal((await db.lobby.findUniqueOrThrow({ where: { id: g.lobbyId } })).status, 'ABANDONED');
    const empty = await create(resumed);
    await resumed.send('lobby:leave', {}, { lobbyId: empty.lobby.id });
    await advance(1800000);
    assert.equal(await db.lobby.count({ where: { id: empty.lobby.id } }), 0);
    await advance(86400000);
    assert.equal(await db.lobby.count({ where: { id: g.lobbyId } }), 0);
    assert.equal(await db.game.count({ where: { lobbyId: g.lobbyId } }), 0);
  });

  await t.test(
    'M05 production entry point recovers a binding bid after abrupt process termination',
    async () => {
      await runtime!.close();
      runtime = undefined;
      const probe = createServer();
      probe.listen(0, '127.0.0.1');
      await once(probe, 'listening');
      const address = probe.address();
      assert.ok(address && typeof address !== 'string');
      const port = address.port;
      await new Promise<void>((resolve) => probe.close(() => resolve()));
      origin = 'http://127.0.0.1:' + address.port;
      let child: ChildProcess | undefined;
      async function boot() {
        child = spawn(process.execPath, ['src/index.ts'], {
          cwd: fileURLToPath(new URL('../', import.meta.url)),
          windowsHide: true,
          stdio: 'ignore',
          env: { ...process.env, DATABASE_URL: url.href, HOST: '127.0.0.1', PORT: String(port) },
        });
        await until(async () => {
          try {
            return (await fetch(origin + '/readyz')).ok;
          } catch {
            return false;
          }
        });
      }
      async function terminate() {
        if (!child || child.exitCode !== null || child.signalCode !== null) return;
        const stopped = once(child, 'exit');
        child.kill('SIGKILL');
        await stopped;
      }
      try {
        await boot();
        const g = await game(10);
        await until(() => g.host.states.get(g.lobbyId)?.phase === 'AUCTION_ACTIVE');
        const state = await synced(g.host, g.lobbyId);
        const bidder = g.host;
        const scope = { ...auctionScope(state), actionId: randomUUID() };
        const receipt = await bidder.send('auction:bid', { amount: 2 }, scope);
        assert.ok(receipt.ok);
        const deadline = (await synced(bidder, g.lobbyId)).auction!.deadline!;
        await terminate();
        await wait(Math.max(0, deadline - Date.now()) + 25);
        await boot();
        const resumed = await connect(bidder.token);
        const snapshot = resumed.states.get(g.lobbyId)!;
        assert.equal(snapshot.history.length, 1);
        assert.equal(snapshot.history[0]?.price, 2);
        assert.equal(snapshot.players.find((p) => p.id === g.hostId)?.balance, 8);
        assert.deepEqual(await resumed.send('auction:bid', { amount: 2 }, scope), receipt);
        assert.equal(await db.collectionEntry.count({ where: { auctionId: scope.auctionId } }), 1);
      } finally {
        await terminate();
      }
    },
  );
});

test('M06 mobile transport ignores old snapshots and requests sync after a revision gap', async (t) => {
  const http = createServer();
  const ioServer = new Server(http);
  let syncRequests = 0;
  const lobbyId = randomUUID();
  const playerId = randomUUID();
  const state: PublicSnapshot = {
    revision: 1,
    serverTime: 0,
    phase: 'LOBBY',
    lobby: { id: lobbyId, code: 'AB12', hostId: playerId },
    settings: createDefaultLobbySettings(),
    gameId: null,
    roundId: null,
    roundIndex: null,
    categoryName: null,
    players: [],
    auction: null,
    lotPassesRemaining: null,
    history: [],
    voting: null,
    revealedResults: null,
  };
  ioServer.on('connection', (socket) => {
    socket.on('state:sync', (e: Envelope, ack: (a: Ack) => void) => {
      syncRequests++;
      socket.emit('state:snapshot', { ...state, revision: 3 });
      ack({ ok: true, actionId: e.actionId, revision: 3 });
    });
    socket.emit('state:snapshot', state);
    socket.emit('session:ready', { memberships: [{ lobbyId, playerId }], forfeitedLobbyIds: [] });
    socket.emit('state:snapshot', { ...state, revision: 3 });
    socket.emit('state:snapshot', { ...state, revision: 2 });
  });
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const address = http.address();
  assert.ok(address && typeof address !== 'string');
  const observed: number[] = [];
  const client = openGuestSocket(
    'http://127.0.0.1:' + address.port,
    'fixture',
    {
      snapshot: (s) => observed.push(s.revision),
      ready() {},
      removed() {},
      offline() {},
      error: assert.fail,
    },
    randomUUID,
  );
  t.after(async () => {
    client.close();
    await ioServer.close();
  });
  await until(() => syncRequests === 1);
  const ack = await client.send('state:sync', { actionId: randomUUID(), lobbyId, payload: {} });
  assert.ok(ack.ok);
  assert.deepEqual(observed, [1, 3]);
});
