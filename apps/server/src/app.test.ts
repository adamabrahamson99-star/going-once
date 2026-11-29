import assert from 'node:assert/strict';
import { once } from 'node:events';
import test, { type TestContext } from 'node:test';
import { createApp } from './app.ts';

async function openServer(context: TestContext, checkDatabase: () => Promise<void>) {
  const server = createApp(checkDatabase).listen(0, '127.0.0.1');
  context.after(() => {
    if (server.listening) {
      return new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
  });

  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}`;
}

test('health stays up while readiness reports database failure without exposing details', async (context) => {
  const check = context.mock.fn(async () => {
    throw new Error('private database details');
  });
  const origin = await openServer(context, check);

  const health = await fetch(`${origin}/healthz`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });
  assert.equal(check.mock.callCount(), 0);

  const readiness = await fetch(`${origin}/readyz`);
  assert.equal(readiness.status, 503);
  assert.deepEqual(await readiness.json(), { status: 'unavailable' });
  assert.equal(check.mock.callCount(), 1);
});

test('readiness succeeds when the migrated database is reachable', async (context) => {
  const origin = await openServer(context, async () => {});
  const ready = await fetch(`${origin}/readyz`);
  assert.equal(ready.status, 200);
  assert.deepEqual(await ready.json(), { status: 'ready' });
});
