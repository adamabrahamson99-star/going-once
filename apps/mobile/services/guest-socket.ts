import { io } from 'socket.io-client';
import {
  snapshotSchema,
  ackSchema,
  readySchema,
  removedSchema,
  type PublicSnapshot,
  type Command,
  type Envelope,
  type Ack,
} from '@going-once/shared';

export type Listener = {
  snapshot: (state: PublicSnapshot) => void;
  removed: (lobbyId: string) => void;
  ready: (memberships: { lobbyId: string; playerId: string }[], forfeitedLobbyIds: string[]) => void;
  offline: () => void;
  error: (message: string) => void;
};

export function openGuestSocket(origin: string, token: string, listener: Listener, randomUUID: () => string) {
  const socket = io(origin, {
    auth: { token },
    transports: ['websocket'],
    autoConnect: false,
    forceNew: true,
    retries: 2,
    ackTimeout: 5000,
  });
  const revisions = new Map<string, number>();
  let ready = false;
  async function send(event: Command, envelope: Envelope): Promise<Ack> {
    if (!ready) return Promise.reject(new Error('Waiting for session sync'));
    if (
      envelope.lobbyId &&
      envelope.revision === undefined &&
      ['lobby:updateSettings', 'lobby:kick', 'game:start'].includes(event)
    ) {
      const revision = revisions.get(envelope.lobbyId);
      if (revision !== undefined) envelope = { ...envelope, revision };
    }
    // Socket.IO retries the same packet and actionId until acknowledged or exhausted.
    const ack = ackSchema.parse(await socket.emitWithAck(event, envelope));
    if (ack.actionId !== envelope.actionId) throw new Error('Mismatched acknowledgement');
    return ack;
  }
  socket.on('state:snapshot', (raw) => {
    const parsed = snapshotSchema.safeParse(raw);
    if (!parsed.success) {
      listener.error('Invalid lobby snapshot');
      return;
    }
    const state = parsed.data;
    const old = revisions.get(state.lobby.id);
    if (old !== undefined && state.revision <= old) return;
    revisions.set(state.lobby.id, state.revision);
    listener.snapshot(state);
    if (ready && old !== undefined && state.revision > old + 1) {
      void send('state:sync', { actionId: randomUUID(), lobbyId: state.lobby.id, payload: {} }).catch(() =>
        listener.error('Could not sync lobby'),
      );
    }
  });
  socket.on('lobby:removed', (raw) => {
    const parsed = removedSchema.safeParse(raw);
    if (!parsed.success) {
      listener.error('Invalid removal notice');
      return;
    }
    const { lobbyId } = parsed.data;
    revisions.delete(lobbyId);
    listener.removed(lobbyId);
  });
  socket.on('session:ready', (raw) => {
    const parsed = readySchema.safeParse(raw);
    if (!parsed.success) {
      listener.error('Invalid session memberships');
      return;
    }
    const { memberships, forfeitedLobbyIds } = parsed.data;
    for (const id of revisions.keys()) {
      if (!memberships.some((m) => m.lobbyId === id)) {
        revisions.delete(id);
        listener.removed(id);
      }
    }
    ready = true;
    listener.ready(memberships, forfeitedLobbyIds);
  });
  socket.on('disconnect', () => {
    ready = false;
    listener.offline();
  });
  socket.on('connect_error', (error) => {
    ready = false;
    listener.error(error.message);
  });
  socket.connect();
  return { send, newActionId: randomUUID, close: () => socket.disconnect() };
}
