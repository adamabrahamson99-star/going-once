import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultLobbySettings, lobbySettingsSchema } from './index.ts';

test('the proposed defaults and timer-off setting validate', () => {
  const defaults = createDefaultLobbySettings();
  assert.equal(defaults.turnSeconds, null);
  assert.deepEqual(lobbySettingsSchema.parse(defaults), defaults);
  assert.equal(lobbySettingsSchema.parse({ ...defaults, turnSeconds: null }).turnSeconds, null);
});

test('invalid numbers, duplicate packs and unknown fields are rejected', () => {
  const defaults = createDefaultLobbySettings();
  for (const change of [
    { budget: 1.5 },
    { budget: 1001 },
    { slots: 2 },
    { turnSeconds: 5 }, { turnSeconds: 10 }, { turnSeconds: 15 }, { turnSeconds: 20 },
    { rounds: 4 },
    { enabledPackSlugs: ['sports', 'sports'] },
    { hostToken: 'private' },
  ]) {
    assert.equal(lobbySettingsSchema.safeParse({ ...defaults, ...change }).success, false);
  }
});

test('callers receive independent defaults', () => {
  createDefaultLobbySettings().enabledPackSlugs.pop();
  assert.equal(createDefaultLobbySettings().enabledPackSlugs.length, 3);
});
