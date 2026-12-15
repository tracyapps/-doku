// The decisions behind cross-device sync: which settings follow an account,
// how a device takes the account's, which change wins, and how games finished
// elsewhere join the local ones.
import test from 'node:test'; import assert from 'node:assert/strict';
import { defaults, normalizeSettings, portableOf, PORTABLE_KEYS, portableSettings, mergeSettings, samePortable, type Settings } from '../src/game/preferences.ts';
import { isNewer, latest, laterThan, shouldRestoreDiscord } from '../src/game/sync.ts';
import { addRecord, latestForSeed, mergeRecords, type PlayRecord } from '../src/game/records.ts';
import { playerFromRecord } from '../src/results/model.ts';

const chosen: Settings = { ...defaults, theme: 'paper', input: 'value', conflicts: true, size: 1.15, weight: 700 };

test('settings: read from storage with anything missing or unknown taking its default', () => {
  assert.deepEqual(normalizeSettings(undefined), defaults);
  assert.deepEqual(normalizeSettings('nonsense'), defaults);
  assert.deepEqual(normalizeSettings(null), defaults);
  const saved = normalizeSettings({ theme: 'plum', input: 'value', size: 1.2, junk: 1, matches: 'yes', weight: 350, font: 'mono', resultViews: { run: false, tape: false } });
  assert.equal(saved.theme, 'plum'); assert.equal(saved.input, 'value'); assert.equal(saved.size, 1.2);
  assert.equal(saved.matches, true, 'an invalid value falls back to the default');
  assert.equal(saved.weight, 350); assert.equal(saved.font, 'mono');
  assert.deepEqual(saved.resultViews, { ...defaults.resultViews, run: false, tape: false }, 'views that were never chosen stay on');
  assert.ok(!('junk' in saved), 'unknown keys are dropped');
});

test('settings: size and note size belong to one screen; everything else follows the account', () => {
  assert.ok(!PORTABLE_KEYS.includes('size') && !PORTABLE_KEYS.includes('noteSize'));
  for (const key of ['theme', 'input', 'timer', 'matches', 'conflicts', 'autocheck', 'removeNotes', 'celebrations', 'weight', 'font', 'resultViews'] as const)
    assert.ok(PORTABLE_KEYS.includes(key), key);
  assert.ok(!('size' in portableOf(chosen)) && !('noteSize' in portableOf(chosen)));
  assert.equal(portableOf(chosen).theme, 'paper');
  // What the server keeps from a sync request: valid values only, never the screen's own sizes.
  const sent = portableSettings({ ...chosen, size: 1.15, futureKey: 'kept' })!;
  assert.ok(!('size' in sent) && !('noteSize' in sent));
  assert.equal(sent.futureKey, 'kept', 'a key this server does not know yet survives for a newer client');
  assert.equal(portableSettings({ theme: 'nope' }), null);
  assert.equal(portableSettings({ input: 'foot' }), null);
  assert.equal(portableSettings({ matches: 'yes' }), null);
  assert.equal(portableSettings({ resultViews: { run: 'yes' } }), null);
  assert.equal(portableSettings({ weight: 3500 }), null);
  assert.equal(portableSettings(null), null);
  assert.equal(portableSettings('paper'), null);
});

test('settings: the account’s replace this device’s, except its own sizes', () => {
  const taken = mergeSettings({ ...defaults, size: 0.85, noteSize: 1.3 }, { ...portableOf(chosen), extra: 1 });  assert.equal(taken.theme, 'paper'); assert.equal(taken.input, 'value'); assert.equal(taken.conflicts, true);
  assert.equal(taken.weight, 700); assert.equal(taken.matches, true, 'a key the account lacks keeps this device’s value');
  assert.equal(taken.size, 0.85); assert.equal(taken.noteSize, 1.3, 'chosen for this screen, so never replaced');
  assert.ok(!('extra' in taken));
  // A screen size that arrives by mistake is ignored too.
  assert.equal(mergeSettings(defaults, { ...portableOf(chosen), size: 2 }).size, defaults.size);
  // A partial or broken resultViews only changes the views it names.
  const views = mergeSettings(defaults, { resultViews: { run: false } }).resultViews;
  assert.deepEqual(views, { ...defaults.resultViews, run: false });
  // Nothing valid in it: nothing changes.
  assert.deepEqual(mergeSettings(chosen, 'nonsense'), chosen);
});

test('settings: two devices agree when everything that syncs is equal', () => {
  assert.ok(samePortable(chosen, { ...chosen, size: 0.9, noteSize: 1.2 }), 'sizes do not count');
  assert.ok(!samePortable(chosen, { ...chosen, theme: 'night' }));
  assert.ok(!samePortable(chosen, { ...chosen, resultViews: { ...chosen.resultViews, run: false } }));
});

test('changes: the most recent stamp wins, and a device never stamps earlier than it has seen', () => {
  const t1 = '2026-12-14T10:00:00.000Z', t2 = '2026-12-14T10:00:05.000Z';
  assert.ok(isNewer(t2, t1) && !isNewer(t1, t2) && !isNewer(t1, t1));
  assert.ok(isNewer(t1, null), 'a change beats no change');
  assert.ok(!isNewer(null, t1) && !isNewer(null, null), 'a device that never changed nothing claims nothing');
  assert.ok(!isNewer('not a time', t1) && isNewer(t1, 'not a time'), 'an unreadable stamp counts as none');
  assert.equal(latest(t1, t2), t2); assert.equal(latest(t2, null), t2); assert.equal(latest(null, null), null);
  // Another device's clock runs ahead: a change made here still lands after it.
  const ahead = new Date(Date.now() + 3600_000).toISOString();
  const mine = laterThan(ahead);
  assert.ok(isNewer(mine, ahead));
  assert.ok(Date.parse(mine) - Date.parse(ahead) <= 5, 'by a hair, so stamps stay close to real time');
  assert.ok(isNewer(laterThan(null), new Date(Date.now() - 1000).toISOString()));
  assert.ok(!Number.isNaN(Date.parse(laterThan('garbage'))));
});

const record = (id: string, seed: string, at: string): PlayRecord => ({
  id, kind: 'daily', daily: seed.slice(6, 16), seed, variant: 'classic', difficulty: seed.slice(-4) as PlayRecord['difficulty'],
  seconds: 300, accuracy: 95, hints: 0, checks: 1, reveals: 0, autofills: 2, assisted: true,
  startedAt: `${at.slice(0, 11)}12:00:00.000Z`, completedAt: at, localDate: seed.slice(6, 16), startHour: 12,
});
const r = (n: number, day = '14', at = `2026-12-${day}T12:${String(n).padStart(2, '0')}:00.000Z`) => record(`r${n}`, `daily:2026-12-${day}:easy`, at);

test('records: games from other devices join the local ones once each, oldest first', () => {
  const local = [r(1), r(3)];
  assert.equal(mergeRecords(local, []), local, 'nothing new: the same list, so nothing re-renders');
  assert.equal(mergeRecords(local, [r(1), r(3)]), local, 'already known: the same list');
  assert.deepEqual(mergeRecords(local, [r(3), r(2), r(2)]).map((x) => x.id), ['r1', 'r2', 'r3']);
  const late = mergeRecords(local, [r(0, '01')]);
  assert.equal(late[0].id, 'r0', 'an older game sorts before newer ones');
  assert.equal(mergeRecords([], [r(5)]).length, 1);
  const once = addRecord([r(1)], r(1));
  assert.equal(once.length, 1);
});

test('records: the newest finish of a puzzle seed is the one that counts', () => {
  const list = [r(1), r(2), r(9, '15'), record('again', 'daily:2026-12-14:easy', '2026-12-14T18:00:00.000Z'), record('f', 'free-1', '2026-12-14T19:00:00.000Z')];
  assert.equal(latestForSeed(list, 'daily:2026-12-14:easy')!.id, 'again');
  assert.equal(latestForSeed(list, 'daily:2026-12-15:easy')!.id, 'r9');
  assert.equal(latestForSeed(list, 'daily:2026-12-14:hard'), null, 'a level that was not finished');
  assert.equal(latestForSeed([], 'daily:2026-12-14:easy'), null);
});

test('results: a synced game becomes your result, with the numbers it was finished with', () => {
  const you = playerFromRecord(r(4));
  assert.equal(you.you, true); assert.equal(you.name, 'You'); assert.equal(you.id, 'r4');
  assert.equal(you.variant, 'classic'); assert.equal(you.difficulty, 'easy'); assert.equal(you.seconds, 300);
  assert.equal(you.accuracy, 95); assert.equal(you.hints, 0); assert.equal(you.checks, 1); assert.equal(you.reveals, 0);
  assert.equal(you.autofills, 2); assert.equal(you.assisted, true);
  assert.equal(you.completedAt, '2026-12-14T12:04:00.000Z');
});

test('Discord: a later launch signs back in only the Discord user who signed in there before', () => {
  assert.ok(shouldRestoreDiscord('111', '111'));
  assert.ok(!shouldRestoreDiscord('222', '111'), 'someone else is playing on this device');
  assert.ok(!shouldRestoreDiscord('111', ''), 'nobody signed in here before');
  assert.ok(!shouldRestoreDiscord('111', null), 'Sign out forgot them');
  assert.ok(!shouldRestoreDiscord('', '111') && !shouldRestoreDiscord(undefined, undefined), 'Discord did not say who is playing');
});
