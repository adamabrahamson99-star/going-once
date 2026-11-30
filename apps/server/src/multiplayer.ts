import { createHash, createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { Server, type Socket } from 'socket.io';
import { queueSize } from '@going-once/game-engine';
import { envelopeSchema, payloads, type Ack, type Catalog, type Command } from '@going-once/shared';
import type { PrismaClient } from './generated/prisma/client.ts';
import { createApp } from './app.ts';
import { project, Rejection, type Room } from './rooms/model.ts';
import { Rooms, nextDeadline, defaultRetention } from './rooms/service.ts';

class RateLimit {
  buckets = new Map<string, { count: number; until: number }>();
  allow(key: string, limit: number, now: number) {
    const old = this.buckets.get(key);
    if (old && now < old.until) return ++old.count <= limit;
    this.buckets.set(key, { count: 1, until: now + 60000 });
    return true;
  }
  prune(now: number) {
    for (const [key, bucket] of this.buckets) if (bucket.until <= now) this.buckets.delete(key);
  }
}

export async function multiplayer(
  db: PrismaClient,
  options: {
    clock?: () => number;
    origins?: string[];
    pepper?: string;
    sessionTtlMs?: number;
    retention?: typeof defaultRetention;
  } = {},
) {
  const now = options.clock ?? Date.now;
  const rooms = new Rooms(db, now, options.retention);
  let recovered = false;
  const app = createApp(async () => {
    if (!recovered) throw new Error('Initializing rooms');
    await db.guestSession.findFirst({ select: { id: true } });
  });
  const server = createServer(app);
  const limits = new RateLimit();
  const sessions = new Map<string, Socket>();
  const queues = new Map<string, Promise<void>>();
  const scheduled = new Map<string, { revision: number; at: number }>();
  const activeTimers = new Set<string>();
  const lostConnections = new Set<string>();
  const notified = new Map<string, number>();
  const recipients = new Map<string, Set<string>>();
  const ttl = options.sessionTtlMs ?? 24 * 60 * 60000;
  let closing = false;
  function hash(token: string) {
    return (options.pepper ? createHmac('sha256', options.pepper) : createHash('sha256'))
      .update(token)
      .digest('hex');
  }
  async function authenticate(token: unknown) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const guest = await db.guestSession.updateManyAndReturn({
      where: { tokenHash: hash(token), expiresAt: { gt: new Date(now()) } },
      data: { lastSeenAt: new Date(now()), expiresAt: new Date(now() + ttl) },
      select: { id: true },
    });
    return guest[0] ?? null;
  }
  const allowOrigin = (methods: string): RequestHandler => (req, res, next) => {
    const origin = req.get('origin');
    if (origin && options.origins?.includes(origin)) {
      res.vary('Origin');
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.set('Access-Control-Allow-Methods', methods);
      if (req.method === 'OPTIONS') {
        res.sendStatus(204);
        return;
      }
    }
    next();
  };
  app.use('/sessions', allowOrigin('POST, OPTIONS'));
  app.use('/catalog', allowOrigin('GET, OPTIONS'));
  app.post('/sessions', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!limits.allow('create:' + req.socket.remoteAddress, 30, now())) {
      res.status(429).json({ errorCode: 'RATE_LIMITED' });
      return;
    }
    const token = randomBytes(32).toString('base64url');
    await db.guestSession.create({ data: { tokenHash: hash(token), expiresAt: new Date(now() + ttl) } });
    res.status(201).json({ token });
  });
  app.post('/sessions/resume', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!limits.allow('resume:' + req.socket.remoteAddress, 60, now())) {
      res.status(429).json({ errorCode: 'RATE_LIMITED' });
      return;
    }
    const id = await authenticate(req.get('authorization')?.match(/^Bearer (\S+)$/)?.[1]);
    if (!id) {
      res.status(401).json({ errorCode: 'UNAUTHORIZED' });
      return;
    }
    res.json({ ok: true });
  });
  // Theme picker: pack and category names only. Never items, ratings or future draws.
  app.get('/catalog/packs', async (req, res) => {
    res.set('Cache-Control', 'public, max-age=60');
    if (!limits.allow('catalog:' + req.socket.remoteAddress, 60, now())) {
      res.status(429).json({ errorCode: 'RATE_LIMITED' });
      return;
    }
    const packs = await db.themePack.findMany({
      where: { active: true },
      select: {
        slug: true,
        name: true,
        entitlementKey: true,
        categories: {
          where: { active: true },
          select: { name: true, _count: { select: { items: { where: { active: true } } } } },
        },
      },
    });
    // List only categories large enough for the smallest game (2 players, 3 slots).
    const smallest = queueSize(2, 3);
    const body: Catalog = {
      packs: packs
        .map((p) => ({
          slug: p.slug,
          name: p.name,
          paid: p.entitlementKey !== null,
          categories: p.categories
            .filter((c) => c._count.items >= smallest)
            .map((c) => c.name)
            .sort((a, b) => a.localeCompare(b)),
        }))
        .filter((p) => p.categories.length)
        .sort((a, b) => Number(a.paid) - Number(b.paid) || a.name.localeCompare(b.name)),
    };
    res.json(body);
  });
  const unavailable: ErrorRequestHandler = (_error, _req, res, next) => {
    if (res.headersSent) {
      next(_error);
      return;
    }
    res.status(503).json({ errorCode: 'UNAVAILABLE' });
  };
  app.use(unavailable);
  const io = new Server(server, {
    maxHttpBufferSize: 16384,
    serveClient: false,
    cors: { origin: options.origins ?? [] },
    allowRequest: (req, done) => {
      const origin = req.headers.origin;
      const parsed = origin ? URL.parse(origin) : null;
      const sameHost =
        parsed && ['http:', 'https:'].includes(parsed.protocol) && parsed.host === req.headers.host;
      done(null, !origin || !!sameHost || !!options.origins?.includes(origin));
    },
  });
  io.use(async (socket, next) => {
    try {
      if (!recovered) return next(new Error('UNAVAILABLE'));
      if (!limits.allow('socket:' + socket.handshake.address, 120, now()))
        return next(new Error('RATE_LIMITED'));
      const guest = await authenticate(socket.handshake.auth.token);
      if (!guest) return next(new Error('UNAUTHORIZED'));
      socket.data.sessionId = guest.id;
      next();
    } catch {
      next(new Error('UNAVAILABLE'));
    }
  });

  function publish(room: Room, force?: Socket) {
    const previous = notified.get(room.id) ?? -1;
    if (room.revision < previous) return;
    const at = nextDeadline(room, rooms.retention);
    if (at === null) scheduled.delete(room.id);
    else scheduled.set(room.id, { revision: room.revision, at });
    const serverTime = now();
    const members = new Set(room.members.filter((m) => m.status !== 'departed').map((m) => m.sessionId));
    for (const previousId of recipients.get(room.id) ?? []) {
      if (!members.has(previousId)) sessions.get(previousId)?.emit('lobby:removed', { lobbyId: room.id });
    }
    recipients.set(room.id, members);
    for (const member of room.members) {
      if (member.status !== 'connected') continue;
      const socket = sessions.get(member.sessionId);
      if (socket && (room.revision > previous || socket === force)) socket.emit('state:snapshot', project(room, serverTime, member.id));
    }
    notified.set(room.id, room.revision);
  }

  let nextCleanup = now() + 60000;
  let cleaning = false;
  async function cleanExpiredGuests() {
    if (cleaning || now() < nextCleanup || closing) return;
    cleaning = true;
    nextCleanup = now() + 60000;
    try {
      await db.$transaction(async (tx) => {
        const expired = await tx.$queryRaw<{ id: string }[]>`SELECT s.id FROM "GuestSession" s
          WHERE s."expiresAt" <= ${new Date(now())}
          AND NOT EXISTS (SELECT 1 FROM "LobbyMember" m WHERE m."sessionId" = s.id)
          AND NOT EXISTS (SELECT 1 FROM "Entitlement" e WHERE e."sessionId" = s.id)
          ORDER BY s."expiresAt" LIMIT 100 FOR UPDATE SKIP LOCKED`;
        const ids = expired.map((s) => s.id);
        if (ids.length) {
          await tx.actionReceipt.deleteMany({ where: { sessionId: { in: ids } } });
          await tx.guestSession.deleteMany({ where: { id: { in: ids } } });
        }
      });
    } catch {
      console.error('Guest retention cleanup will retry.');
    } finally {
      cleaning = false;
    }
  }
  async function runDue() {
    limits.prune(now());
    if (!recovered) {
      await recover();
      return;
    }
    await cleanExpiredGuests();
    for (const id of lostConnections) {
      lostConnections.delete(id);
      enqueue(id, () => markDisconnected(id));
    }
    await Promise.all(
      Array.from(scheduled, async ([id, timer]) => {
        if (timer.at > now() || activeTimers.has(id) || closing) return;
        activeTimers.add(id);
        try {
          const room = await rooms.update(id, { kind: 'tick', revision: timer.revision });
          if (room) publish(room);
          else {
            scheduled.delete(id);
            notified.delete(id);
            recipients.delete(id);
          }
        } catch {
          console.error('Could not advance a lobby deadline. Retrying.');
        } finally {
          activeTimers.delete(id);
        }
      }),
    );
  }
  let recovering = false;
  let retryAfter = 0;
  async function recover() {
    if (recovering || closing || now() < retryAfter) return;
    recovering = true;
    try {
      const existing = await db.lobby.findMany({ select: { id: true } });
      for (const { id } of existing) {
        const room = await rooms.update(id, { kind: 'recovery' });
        if (room) publish(room);
      }
      recovered = true;
    } catch {
      console.error('Multiplayer recovery is waiting for the database.');
      retryAfter = now() + 2000;
    } finally {
      recovering = false;
    }
  }
  await recover();
  const ticker = setInterval(() => {
    void runDue();
  }, 200);
  ticker.unref();

  function enqueue(id: string, work: () => Promise<void>) {
    const task = (queues.get(id) ?? Promise.resolve()).then(work).catch(() => {
      console.error('Guest connection operation failed.');
    });
    queues.set(id, task);
    void task.then(() => {
      if (queues.get(id) === task) queues.delete(id);
    });
  }
  async function updateMemberships(id: string, connected: boolean, force?: Socket) {
    const members = await db.lobbyMember.findMany({
      where: { sessionId: id, status: { not: 'archived' } },
      select: { lobbyId: true, status: true },
    });
    const resumed: { lobbyId: string; playerId: string }[] = [];
    const forfeitedLobbyIds: string[] = [];
    for (const { lobbyId, status } of members) {
      if (status === 'departed') {
        forfeitedLobbyIds.push(lobbyId);
        continue;
      }
      const room = await rooms.update(lobbyId, {
        kind: connected ? 'connected' : 'disconnected',
        sessionId: id,
      });
      if (room) {
        publish(room, force);
        const seat = room.members.find((m) => m.sessionId === id && m.status === 'connected');
        if (seat) resumed.push({ lobbyId, playerId: seat.id });
        else if (room.members.some((m) => m.sessionId === id && m.status === 'departed'))
          forfeitedLobbyIds.push(lobbyId);
      }
    }
    if (force?.connected) force.emit('session:ready', { memberships: resumed, forfeitedLobbyIds });
  }

  async function markDisconnected(id: string) {
    if (sessions.has(id)) return;
    try {
      await updateMemberships(id, false);
    } catch {
      lostConnections.add(id);
    }
  }

  io.on('connection', (socket) => {
    const id: string = socket.data.sessionId;
    const old = sessions.get(id);
    sessions.set(id, socket);
    const expires = setTimeout(() => socket.disconnect(true), ttl);
    expires.unref();
    old?.disconnect(true);
    enqueue(id, async () => {
      if (sessions.get(id) === socket) {
        try {
          await updateMemberships(id, true, socket);
        } catch {
          socket.disconnect(true);
        }
      }
    });
    socket.on('disconnect', () => {
      clearTimeout(expires);
      if (sessions.get(id) !== socket) return;
      sessions.delete(id);
      enqueue(id, () => markDisconnected(id));
    });
    for (const event of Object.keys(payloads) as Command[]) {
      socket.on(event, (raw: unknown, callback: unknown) => {
        if (typeof callback !== 'function') return;
        const ack = (result: Ack) => callback(result);
        const envelope = envelopeSchema.safeParse(raw);
        const allowed = limits.allow('actions:' + id, 240, now());
        if (!envelope.success) {
          ack({
            ok: false,
            actionId: '',
            revision: 0,
            errorCode: allowed ? 'INVALID_INPUT' : 'RATE_LIMITED',
          });
          return;
        }
        const e = envelope.data;
        const fail = (errorCode: string) => ack({ ok: false, actionId: e.actionId, revision: 0, errorCode });
        if (
          !allowed ||
          ((event === 'lobby:create' || event === 'lobby:join') && !limits.allow('lobbies:' + id, 30, now()))
        ) {
          fail('RATE_LIMITED');
          return;
        }
        enqueue(id, async () => {
          if (sessions.get(id) !== socket) {
            fail('UNAUTHORIZED');
            return;
          }
          try {
            const outcome = await rooms.command(id, event, e);
            if (outcome.room) publish(outcome.room, outcome.sync ? socket : undefined);
            ack(outcome.ack);
          } catch (error) {
            fail(error instanceof Rejection ? error.message : 'UNAVAILABLE');
          }
        });
      });
    }
  });

  return {
    server,
    runDue,
    close: async () => {
      closing = true;
      clearInterval(ticker);
      await io.close();
      await Promise.all(queues.values());
      while (activeTimers.size || recovering || cleaning)
        await new Promise((resolve) => setTimeout(resolve, 10));
    },
  };
}
