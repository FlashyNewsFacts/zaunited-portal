import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPROVED_RANKS, validateRealm, type Realm } from '../src/lib/realm.ts';
import type { KingdomData } from '../src/lib/kingdom.ts';

const read = (file: string) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));
const kingdom = (): KingdomData => read('kingdom.json');
const realm = (): Realm => read('realm.json');

test('the committed realm.json is valid', () => {
  assert.deepEqual(validateRealm(realm(), kingdom()), []);
});

test('there are three factions, one per platform, with the approved names', () => {
  const byPlatform = Object.fromEntries(realm().factions.map((f) => [f.platform, f.name]));
  assert.deepEqual(byPlatform, {
    youtube: 'The Order of the Ember',
    tiktok: 'The Stonewright Guild',
    instagram: 'The Moonveil Court',
  });
});

test('first petitions are the genuine Day 1 requests, and the Moonveil Court is invited (not empty)', () => {
  const [ember, stone, moon] = ['youtube', 'tiktok', 'instagram'].map((p) => realm().factions.find((f) => f.platform === p)!);
  assert.deepEqual(ember.petition, { author: '@AkhiFR', text: 'A dragon to defend thy king 🐉' });
  assert.deepEqual(stone.petition, {
    author: 'Apple.222',
    text: 'we need a house for me and a wall to protect from animals',
  });
  assert.equal(moon.petition, null);
  assert.match(moon.invitation ?? '', /first eligible community petition/);
  assert.doesNotMatch(moon.invitation ?? '', /no members|empty/i);
});

const faction = (p: string) => realm().factions.find((f) => f.platform === p)!;
const day = (p: string, d: number) => faction(p).achievements.find((a) => a.day === d)?.points.join(' ') ?? '';

test('Day 1 achievements are preserved: an unhatched egg, an unfinished house and a wall that stopped a boar', () => {
  assert.match(day('youtube', 1), /has not hatched/);
  assert.doesNotMatch(day('youtube', 1), /evil/i);
  assert.match(day('tiktok', 1), /not finished/);
  assert.match(day('tiktok', 1), /boar/);
});

test('Day 3: the egg has cracked but not hatched, and its nature stays unknown', () => {
  const all = realm().factions.flatMap((f) => f.achievements.flatMap((a) => a.points)).join(' ');
  assert.match(day('youtube', 3), /violet crack/);
  assert.match(day('youtube', 3), /has not hatched/);
  assert.doesNotMatch(all, /\b(egg|dragon) (has )?hatched\b|\bhatchling\b/i);
  assert.doesNotMatch(all, /evil/i);
});

test('Day 3: the castle is under construction, not finished, around the recognisable red hut', () => {
  assert.match(day('youtube', 3), /under construction, not finished/);
  assert.match(day('youtube', 3), /red hut, which stays recognisable/);
  const all = JSON.stringify(realm());
  assert.doesNotMatch(all, /castle (is )?(complete|completed|finished|built)\b/i);
});

test('Day 3: Moonveil progress comes from the YouTube story day, and the Stonewright Guild keeps its Day 1 work', () => {
  assert.match(day('instagram', 3), /Tol emerges/);
  assert.match(day('instagram', 3), /Instagram versions are still pending/);
  assert.match(day('tiktok', 3), /wall still stands/);
  assert.match(faction('tiktok').invitation ?? '', /welcomes new petitions/);
});

test('the egg prompt invites comments only: no votes, results or counts', () => {
  const c = realm().callout!;
  assert.equal(c.title, 'The dragon egg has cracked.');
  assert.equal(c.question, 'Protect it or investigate it?');
  assert.match(c.text, /no vote count/);
  const r = realm() as unknown as { callout: Record<string, unknown> };
  r.callout.votes = 10;
  assert.ok(validateRealm(r, kingdom()).some((e) => e.includes('callout.votes is not allowed')));
});

test('a faction cannot claim an achievement from an unpublished story day', () => {
  const k = kingdom();
  k.story.storyDays = [];
  assert.ok(validateRealm(realm(), k).some((e) => e.includes('Story Day 1 is not recorded')));
});

test('follower counts cannot be duplicated into realm.json', () => {
  const r = realm() as unknown as { factions: Record<string, unknown>[] };
  r.factions[0].followers = 7;
  assert.ok(validateRealm(r, kingdom()).some((e) => e.includes('come from the census')));
});

test('the Royal Hierarchy is exactly the approved six ranks, in order, with nobody promoted', () => {
  assert.deepEqual(realm().ranks, [...APPROVED_RANKS]);
  assert.deepEqual(APPROVED_RANKS, ['Wanderer', 'Settler', 'Artisan', 'Guildmaster', 'Noble', 'Royal Council']);
  const r = realm() as unknown as Record<string, unknown>;
  assert.equal('members' in r || 'promotions' in r, false);
  r.ranks = ['Wanderer', 'Settler', 'Noble'];
  assert.ok(validateRealm(r, kingdom()).some((e) => e.includes('approved hierarchy')));
});

test('proposals are open ideas only: no votes, winners or rankings', () => {
  assert.deepEqual(
    realm().proposals.map((p) => [p.title, p.status]),
    [
      ['Better Defences', 'open'],
      ['Raise an Army', 'open'],
      ['Dragon Sanctuary', 'open'],
    ],
  );
  const r = realm() as unknown as { proposals: Record<string, unknown>[] };
  r.proposals[0].votes = 42;
  r.proposals[1].status = 'won';
  const errors = validateRealm(r, kingdom());
  assert.ok(errors.some((e) => e.includes('no votes, winners or rankings')));
  assert.ok(errors.some((e) => e.includes('status must be "open"')));
});

test('Day 4 faction progress: bronze for the Ember, preparations for Moonveil, Stonewright work kept', () => {
  assert.match(day('youtube', 4), /bronze equipment/);
  assert.match(day('youtube', 4), /has not hatched/);
  assert.match(day('instagram', 4), /scythe-bearing knight/);
  assert.match(day('instagram', 4), /prepares/);
  assert.match(day('tiktok', 4), /wall still stands, the house is still unfinished/);
});
