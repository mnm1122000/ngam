// One worker's share of the random full games (started by test-engine.js).
import assert from 'node:assert/strict';
import { parentPort, workerData as D } from 'node:worker_threads';
import { Game, PLATE_MAX } from '../js/engine.js';
import { ITEMS } from '../js/challenges.js';
import { think } from '../js/bots.js';
const A = (g, id, type, x, now) => g.handle(id, { type, ...x }, now), seen = new Set(); let games = 0;
for (let k = D.from; k < D.games; k += D.step) {
  const g = Game.create('ABCDE', { id: 'p0', name: 'P0' }), mem = {}; let now = 1000, guard = 0;
  for (let i = 1; i < 2 + (k % 11); i++) g.addPlayer({ id: 'p' + i, name: 'p' + i });
  A(g, 'p0', 'settings', { patch: { rounds: [5, 8, 12][k % 3], place: k % 2 ? 'far' : 'room', bets: k % 4 !== 0 } }, 0);
  for (const p of g.s.players) A(g, p.id, 'items', { has: Object.keys(ITEMS).filter(() => Math.random() < 0.8) }, 0);
  assert.ok(A(g, 'p0', 'start', {}, now).ok);
  while (g.s.phase !== 'over') {
    assert.ok(++guard < 40000, 'stuck in ' + g.s.phase + ' ' + g.s.r?.ch + ' ' + g.s.r?.step);
    now += 200; g.tick(now); if (g.s.r) seen.add(g.s.r.ch);
    for (const p of g.s.players.slice()) { const m = (mem[p.id] ||= {}), v = !m.done || now % 1000 === 0 || m.p !== g.s.phase + g.s.r?.step + g.s.r?.turn + g.s.r?.i + g.s.r?.by + g.s.r?.ch ? g.viewFor(p.id) : null; m.p = g.s.phase + g.s.r?.step + g.s.r?.turn + g.s.r?.i + g.s.r?.by + g.s.r?.ch; if (v) think(v, p.id, now, m, (a) => g.handle(p.id, a, now)); }
    if (g.s.phase === 'result') A(g, 'p0', 'next', {}, now);
    if (Math.random() < 0.0008 && g.s.players.length > 2) A(g, g.s.players.at(-1).id, 'leave', {}, now);
    if (Math.random() < 0.0008) g.addPlayer({ id: 'x' + guard, name: 'x' });
    if (g.s.r?.plates) for (const id of g.here()) { assert.ok(g.s.r.money[id] >= 0); assert.ok(g.s.r.plates[id].length <= PLATE_MAX); }
    assert.ok(Object.values(g.s.score).every(Number.isFinite));
  }
  games++;
}
parentPort.postMessage({ games, seen: [...seen] });
