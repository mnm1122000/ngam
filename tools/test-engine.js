// Rule tests + random full games:  node tools/test-engine.js
import assert from 'node:assert/strict';
import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { Game, STEPS } from '../js/engine.js';
import { CHALLENGES, ITEMS, PACKS, PLATES, WORDS, byId, blob, clip, area, colourGap } from '../js/challenges.js';
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const ids = (k) => Array.from({ length: k }, (_, i) => 'p' + i);
const room = (k, patch = {}) => { const g = Game.create('ABCDE', { id: 'p0', name: 'P0' }); for (const id of ids(k).slice(1)) g.addPlayer({ id, name: id }); assert.ok(g.handle('p0', { type: 'settings', patch }, 0).ok); return g; };
const A = (g, id, type, x = {}, now = 0) => g.handle(id, { type, ...x }, now);
const play = (g, ch, p, bets = {}) => { for (const k of Object.keys(ITEMS)) A(g, 'p0', 'items', { has: Object.keys(ITEMS) }); assert.ok(A(g, 'p0', 'start').ok); assert.ok(A(g, 'p0', 'swap', { id: ch }).ok, ch); if (p) Object.assign(g.s.r.p, p); for (const x of g.s.players) assert.ok(A(g, x.id, 'ready', { bet: bets[x.id] ?? null }).ok); assert.equal(g.s.phase, 'play'); };

test('challenge list is clean', () => {
  assert.ok(CHALLENGES.length >= 30); assert.equal(new Set(CHALLENGES.map((c) => c.id)).size, CHALLENGES.length);
  for (const c of CHALLENGES) { assert.ok(PACKS[c.pack] && c.how && c.tip && c.name.length <= 20, c.id); for (const i of c.items || []) assert.ok(ITEMS[i]); if (c.bet) assert.ok(c.bet[0] > c.bet[1] && c.bet[1] > c.bet[2], c.id); if (['find', 'bring', 'last', 'report'].includes(c.kind)) assert.ok(c.time); if (c.kind === 'report') assert.ok(c.ask && c.unit); }
  for (const l of Object.values(PLATES)) assert.equal(new Set(l).size, 18); for (const l of Object.values(WORDS)) assert.equal(new Set(l).size, 10);
});
test('5, 3, 1 for the closest, equal results share a place', () => {
  const g = room(4, { bets: false }); play(g, 'stop', { target: 5 });
  A(g, 'p0', 'sub', { v: 5.1 }); A(g, 'p1', 'sub', { v: 4.9 }); A(g, 'p2', 'sub', { v: 5.5 }); A(g, 'p3', 'sub', { v: null });
  assert.equal(g.s.phase, 'result'); assert.deepEqual(g.s.score, { p0: 5, p1: 5, p2: 1, p3: 0 });
});
test('bet on how close you will be: +1, +2, +4, or minus 1', () => {
  const g = room(4); play(g, 'stop', { target: 5 }, { p0: 2, p1: 1, p2: 0, p3: 2 });
  A(g, 'p0', 'sub', { v: 5.05 }); A(g, 'p1', 'sub', { v: 5.2 }); A(g, 'p2', 'sub', { v: 6 }); A(g, 'p3', 'sub', { v: 7 });
  assert.deepEqual(g.s.score, { p0: 9, p1: 5, p2: 0, p3: -1 });
});
test('bet on who wins gives 1 and never costs anything', () => {
  const g = room(3); play(g, 'colourhunt', null, { p0: 'p1', p1: 'p1', p2: 'p2' });
  A(g, 'p1', 'found', { ms: 100 }); A(g, 'p0', 'found', { ms: 90 }); A(g, 'p2', 'found', { ms: 300 }); assert.equal(g.s.phase, 'check');
  A(g, 'p1', 'obj', { target: 'p0' }); A(g, 'p2', 'obj', { target: 'p0' }); for (const id of ids(3)) A(g, id, 'fair');
  assert.deepEqual(g.s.score, { p0: 1, p1: 6, p2: 3 });
});
test('items: one is enough in the same room, everyone needs one far apart', () => {
  const g = room(3); A(g, 'p1', 'items', { has: ['scale', 'nonsense'] }); assert.equal(g.why(byId('steady')), null); assert.match(g.why(byId('cut')), /fruit/);
  A(g, 'p0', 'settings', { patch: { place: 'far' } }); assert.match(g.why(byId('steady')), /scale/); for (const id of ids(3)) A(g, id, 'items', { has: ['scale'] }); assert.equal(g.why(byId('steady')), null);
});
test('last one in wins', () => { const g = room(3, { bets: false }); play(g, 'leg'); A(g, 'p1', 'out', {}, 1000); A(g, 'p0', 'out', {}, 5000); for (const id of ids(3)) A(g, id, 'fair', {}, 6000); assert.deepEqual(g.s.score, { p0: 3, p1: 1, p2: 5 }); });
test('imposter stays secret, and scoring: vote 1, escape 2, word 1', () => {
  for (const caught of [true, false]) {
    const g = room(4); play(g, 'word'); const imp = g.s.r.imp[0], crew = ids(4).filter((x) => x !== imp);
    const vi = JSON.stringify(g.viewFor(imp)), vc = g.viewFor(crew[0]); assert.ok(!vi.includes(g.s.r.word)); assert.equal(vc.r.word, g.s.r.word); assert.ok(!('imp' in vc.r) && !vc.r.isImp);
    for (const id of ids(4)) A(g, id, 'ready'); assert.equal(g.s.phase, 'vote');
    A(g, imp, 'vote', { target: crew[0] }); A(g, crew[0], 'vote', { target: imp }); A(g, crew[1], 'vote', { target: caught ? imp : crew[0] }); A(g, crew[2], 'vote', { target: caught ? imp : crew[0] });
    if (caught) { assert.equal(g.s.phase, 'last'); A(g, imp, 'pick', { word: g.s.r.word }); assert.deepEqual(ids(4).map((x) => g.s.score[x]), [1, 1, 1, 1]); } else { assert.equal(g.s.score[imp], 2); assert.equal(g.s.score[crew[0]], 1); }
  }
});
test('buzzer imposter goes one by one and hides the time from the imposter', () => {
  const g = room(5); play(g, 'buzzer'); const o = g.s.r.order; assert.ok(!A(g, o[1], 'sub', { v: 2 }).ok); assert.equal(g.viewFor(g.s.r.imp[0]).r.word, undefined); assert.equal(g.viewFor(g.s.r.imp[0]).r.opts, undefined);
  for (const id of o) A(g, id, 'sub', { v: 2 }); assert.equal(g.s.phase, 'vote');
});
test('auction: no overspending, full plates stop, money is paid', () => {
  const g = room(3, { bets: false }); play(g, 'plate'); assert.ok(!A(g, 'p0', 'bid', { n: 21 }).ok); assert.ok(A(g, 'p0', 'bid', { n: 4 }).ok); assert.ok(!A(g, 'p1', 'bid', { n: 4 }).ok); assert.ok(!A(g, 'p0', 'bid', { n: 6 }).ok);
  g.tick(g.s.endsAt); assert.equal(g.s.r.step, 'sold'); assert.equal(g.s.r.money.p0, 16); assert.equal(g.s.r.plates.p0.length, 1); g.tick(g.s.endsAt); assert.equal(g.s.r.step, 'lot');
});
test('bida: raise or drop, 3 for doing it, 1 each for the others when it fails', () => {
  for (const good of [true, false]) {
    const g = room(3); play(g, 'bidstop', { target: 5 }); const [a, b, c] = g.s.r.alive;
    A(g, a, 'raise', { i: 5 }); assert.ok(!A(g, b, 'raise', { i: 5 }).ok); A(g, b, 'raise', { i: 9 }); A(g, c, 'drop'); A(g, a, 'drop'); assert.equal(g.s.r.step, 'prove'); assert.equal(g.s.r.by, b);
    A(g, b, 'sub', { v: good ? 5.2 : 5.21 }); assert.deepEqual([a, b, c].map((x) => g.s.score[x]), good ? [0, 3, 0] : [1, 0, 1]);
  }
  const g = room(2); play(g, 'name'); A(g, g.s.r.alive[0], 'drop'); assert.equal(g.s.r.step, 'prove'); assert.equal(STEPS.name[g.s.r.cur], 1);
});
test('hidden number never reaches a phone; cutting and colours add up', () => {
  const g = room(2); play(g, 'number', { target: 42 }); assert.equal(g.viewFor('p1').r.p.target, undefined); A(g, 'p1', 'guess', { n: 50 }); assert.deepEqual(g.viewFor('p1').r.tries, [[50, -1]]);
  for (let i = 1; i < 40; i++) { const b = blob(i * 977), t = area(b), l = area(clip(b, [-3, 0.1], [3, 0.2])), r = area(clip(b, [3, 0.2], [-3, 0.1])); assert.ok(Math.abs(l + r - t) < 1e-6); assert.ok(b.every(([x, y]) => Math.hypot(x, y) < 1.55)); }
  assert.equal(colourGap([10, 50, 50], [10, 50, 50]), 0); assert.ok(colourGap([0, 80, 50], [180, 80, 50]) > 20);
});
test('real-thing challenges: time to do it, then time to measure', () => {
  const g = room(2, { bets: false }); play(g, 'stack'); A(g, 'p0', 'sub', { v: 4 }); g.tick(g.s.endsAt); assert.equal(g.s.r.step, 'enter'); A(g, 'p1', 'sub', { v: 9 }); assert.equal(g.s.phase, 'check'); A(g, 'p0', 'fair'); A(g, 'p1', 'fair'); assert.deepEqual(g.s.score, { p0: 3, p1: 5 });
});
// Random full games, shared out over a few workers so they take seconds.
const GAMES = 600, W = Math.min(6, Math.max(2, os.availableParallelism() - 2));
const parts = await Promise.all(Array.from({ length: W }, (_, i) => new Promise((yes, no) => { const w = new Worker(new URL('./random-games.js', import.meta.url), { workerData: { from: i, step: W, games: GAMES } }); w.on('message', yes); w.on('error', no); })));
const seen = new Set(parts.flatMap((p) => p.seen)), games = parts.reduce((a, p) => a + p.games, 0);
test('600 random games finish, with people leaving and joining', () => { assert.equal(games, GAMES); assert.equal(seen.size, CHALLENGES.length, 'never played: ' + CHALLENGES.filter((c) => !seen.has(c.id)).map((c) => c.id)); });
console.log(`\n${n} tests passed, ${games} random games, ${CHALLENGES.length} challenges`);
