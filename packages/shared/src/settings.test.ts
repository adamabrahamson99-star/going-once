import assert from 'node:assert/strict';
import test from 'node:test';
import {
  budgetPresets,
  createDefaultLobbySettings,
  lobbySettingsSchema,
  nextPreset,
  roundPresets,
  slotPresets,
  timerPresets,
} from './index.ts';

test('the defaults and every preset validate', () => {
  const defaults = createDefaultLobbySettings();
  assert.equal(defaults.auctionSeconds, 15);
  assert.deepEqual(lobbySettingsSchema.parse(defaults), defaults);
  for (const budget of budgetPresets) assert.ok(lobbySettingsSchema.safeParse({ ...defaults, budget }).success);
  for (const slots of slotPresets) assert.ok(lobbySettingsSchema.safeParse({ ...defaults, slots }).success);
  for (const auctionSeconds of timerPresets)
    assert.ok(lobbySettingsSchema.safeParse({ ...defaults, auctionSeconds }).success);
  for (const rounds of roundPresets) assert.ok(lobbySettingsSchema.safeParse({ ...defaults, rounds }).success);
});

test('values outside the presets, duplicate or empty packs and unknown fields are rejected', () => {
  const defaults = createDefaultLobbySettings();
  for (const change of [
    { budget: 25 },
    { budget: 60 },
    { budget: 1.5 },
    { slots: 2 },
    { slots: 6 },
    { auctionSeconds: 5 },
    { auctionSeconds: 60 },
    { turnSeconds: 15 },
    { rounds: 0 },
    { rounds: 6 },
    { enabledPackSlugs: [] },
    { enabledPackSlugs: ['sports', 'sports'] },
    { votingEnabled: true },
    { hostToken: 'private' },
  ]) {
    assert.equal(lobbySettingsSchema.safeParse({ ...defaults, ...change }).success, false, JSON.stringify(change));
  }
});

test('preset buttons cycle in order and wrap around', () => {
  assert.deepEqual(
    [10, 20, 30, 40, 50].map((b) => nextPreset(budgetPresets, b as (typeof budgetPresets)[number])),
    [20, 30, 40, 50, 10],
  );
  assert.equal(nextPreset(slotPresets, 5), 3);
  assert.deepEqual(
    [10, 15, 20, 30].map((seconds) => nextPreset(timerPresets, seconds as (typeof timerPresets)[number])),
    [15, 20, 30, 10],
  );
  assert.equal(nextPreset(roundPresets, 5), 1);
});

test('callers receive independent defaults', () => {
  createDefaultLobbySettings().enabledPackSlugs.pop();
  assert.equal(createDefaultLobbySettings().enabledPackSlugs.length, 3);
});
