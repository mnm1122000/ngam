// NGAM! — test players (?dev=1, the bench and the random-game tests). They only see what a player's phone sees.
import { byId, SOLO } from './challenges.js?v=1';
import { STEPS } from './engine.js?v=1';
const R = (a, b) => a + Math.random() * (b - a), any = (l) => l[Math.floor(Math.random() * l.length)];
export function think(v, me, now, mem, act) {
  const r = v.r; if (!r || !r.inIt) return;
  const c = byId(r.ch), key = [v.phase, v.no, r.ch, r.step, r.turn, r.i, r.by, r.turnId, r.tries?.length].join('/');
  if (mem.key !== key) { mem.key = key; mem.at = now + R(500, 2600); mem.done = false; }
  if (mem.done || now < mem.at) return;
  mem.done = true;
  const oth = r.in.filter((x) => x !== me), t = r.p.target;
  if (v.phase === 'card') return act({ type: 'ready', bet: r.bk === 'near' ? any([null, 0, 1, 2]) : r.bk === 'who' ? any(r.in) : null });
  if (v.phase === 'check') { if (Math.random() < 0.1) act({ type: 'obj', target: any(oth) }); return act({ type: 'fair' }); }
  if (v.phase === 'vote') { const l = r.plates ? oth.filter((x) => r.plates[x].length) : r.isImp !== undefined ? oth : oth.filter((x) => r.res[x]); return l.length && act({ type: 'vote', target: any(l) }); }
  if (v.phase === 'last') return r.caught === me && act({ type: 'pick', word: any(r.opts) });
  if (v.phase !== 'play') return;
  if (c.kind === 'number') { if (r.mine) return; let a = 1, b = 100; for (const [n, s] of r.tries || []) { if (s > 0) a = Math.max(a, n + 1); if (s < 0) b = Math.min(b, n - 1); } return act({ type: 'guess', n: Math.round((a + b) / 2) }); }
  if (SOLO.includes(c.kind) || c.kind === 'report') return act({ type: 'sub', v: c.kind === 'colour' ? t.map((x) => x + R(-12, 12)) : c.kind === 'reflex' ? R(220, 480) : t != null ? Math.max(0, t * R(0.85, 1.15)) : Math.round(R(0, 15)) });
  if (c.kind === 'find' || c.kind === 'bring') return act({ type: 'found', ms: R(3000, 20000) });
  if (c.kind === 'last') { if (Math.random() < 0.6) act({ type: 'out' }); else { mem.done = false; mem.at = now + 3000; } return; }
  if (r.step === 'talk') return act({ type: 'ready' });
  if (r.step === 'turns') return r.order[r.turn] === me && act({ type: 'sub', v: (r.word || 3) + R(-0.4, 0.4) });
  if (r.step === 'lot') return r.by !== me && Math.random() < 0.6 && r.money[me] > r.price && r.plates[me].length < 5 && act({ type: 'bid', n: r.price + 1 });
  if (r.step === 'bid') return r.turnId === me && act(r.cur < 0 || Math.random() < 0.6 ? { type: 'raise', i: Math.min(STEPS[c.kind].length - 1, r.cur + 1 + Math.floor(R(0, 3))) } : { type: 'drop' });
  if (r.step === 'prove') return r.by === me && (c.kind === 'name' ? (mem.wait ? act({ type: 'sub' }) : (mem.wait = 1, mem.done = false, mem.at = now + 5000)) : act({ type: 'sub', v: t + R(-0.5, 0.5) }));
  if (r.step === 'judge') return r.by !== me && act({ type: 'judge', ok: Math.random() < 0.6 });
}
