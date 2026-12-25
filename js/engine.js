// NGAM! — rules engine. Pure state machine: no DOM, no network, no clock (the caller passes `now`).
// Runs on the host phone, and the host plays too. Everyone gets viewFor(pid), which never holds
// another player's role, bet or vote before it is time.
import { CHALLENGES, PACKS, ITEMS, SOLO, WORDS, PLATES, byId, colourGap } from './challenges.js?v=1';

export const MAX_PLAYERS = 12, ROUNDS = [5, 8, 12], PTS = [5, 3, 1], BET_PTS = [1, 2, 4], MONEY = 20, PLATE_MAX = 5;
const SOLO_MS = 60000, CHECK_MS = 40000, VOTE_MS = 60000, LAST_MS = 25000, TURN_MS = 20000, LOT_MS = 11000, AFTER_BID_MS = 5000, SOLD_MS = 2000, PROVE_MS = 30000, ENTER_MS = 120000, LEAD_MS = 4000;
export const STEPS = { name: Array.from({ length: 40 }, (_, i) => i + 1), bidstop: [2, 1.5, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.1, 0.08, 0.06, 0.05, 0.04, 0.03, 0.02, 0.01] };
const ok = { ok: true }, no = (error) => ({ ok: false, error }), fin = (n) => (typeof n === 'number' && Number.isFinite(n) ? n : null);

export class Game {
  static create(code, host) {
    const g = new Game({ code, host: host.id, phase: 'lobby', players: [], score: {}, st: {}, no: 0, used: [], endsAt: 0, total: 0, r: null, settings: { rounds: 8, place: 'room', bets: true, packs: Object.keys(PACKS), off: [], forfeit: '' } });
    g.addPlayer(host);
    return g;
  }
  constructor(s, rng = Math.random) { this.s = s; this.rng = rng; this.ev = []; }

  // ---------- helpers ----------
  p(id) { return this.s.players.find((p) => p.id === id); }
  emit(type, d = {}) { this.ev.push({ type, ...d }); }
  drainEvents() { const e = this.ev; this.ev = []; return e; }
  rnd(n) { return Math.floor(this.rng() * n); }
  shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = this.rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  set(phase, ms, now) { this.s.phase = phase; this.clock(ms, now); }
  clock(ms, now) { this.s.total = ms; this.s.endsAt = ms ? now + ms : 0; }
  ch() { return byId(this.s.r?.ch); }
  here() { return this.s.r.in.filter((id) => this.p(id)); } // who plays this round and is still in the room
  stat(id) { return (this.s.st[id] ||= { wins: 0, bet: 0, near: null }); }

  addPlayer({ id, name, emoji, bot = false }) {
    const s = this.s, cur = this.p(id);
    name = String(name || '').trim().slice(0, 16) || 'Player'; emoji = /^c\d$/.test(emoji) ? emoji : cur?.emoji || 'c0';
    if (cur) { Object.assign(cur, { name, emoji }); return { ok: true, rejoin: true }; }
    if (s.players.length >= MAX_PLAYERS) return no('The room is full.');
    s.players.push({ id, name, emoji, bot, has: [] }); s.score[id] ||= 0;
    this.emit('join', { by: id });
    return ok;
  }
  // Same room: one scale is enough for everyone. Far apart: everybody needs their own.
  items() { const l = this.s.players; return Object.keys(ITEMS).filter((k) => (this.s.settings.place === 'far' ? l.every((p) => p.bot || p.has.includes(k)) : l.some((p) => p.has.includes(k)))); }
  why(c) {
    const s = this.s.settings, miss = (c.items || []).filter((k) => !this.items().includes(k));
    if (this.s.players.length < (c.min || 2)) return `needs ${c.min || 2} players`;
    if (miss.length) return 'needs ' + miss.map((k) => ITEMS[k].toLowerCase()).join(', ');
    if (!s.packs.includes(c.pack) || s.off.includes(c.id)) return 'switched off';
    return null;
  }
  playable() { return CHALLENGES.filter((c) => !this.why(c)); }
  blocker() {
    if (this.s.players.length < 2) return 'You need at least 2 players.';
    return this.playable().length ? null : 'Nothing to play. Switch on a pack or tick the things you have.';
  }

  // ---------- choosing and starting a round ----------
  next(now) {
    const s = this.s;
    if (s.no >= s.settings.rounds) return this.finish(now);
    s.no++; this.deal(this.choose(), now);
  }
  // not played yet first, then the ones played longest ago; never two of the same pack in a row if it can be helped
  choose(not = null) {
    const s = this.s, last = byId(s.used.at(-1)), all = this.playable(), l = all.filter((c) => c.id !== not), pool = l.length ? l : all.length ? all : [byId('stop')];
    const rank = (c) => (s.used.includes(c.id) ? 10 + s.used.lastIndexOf(c.id) : 0) + (last && c.pack === last.pack ? 3 : 0) + (last && c.kind === last.kind ? 3 : 0);
    // first a pack, then a challenge in it, so the long list of phone games does not crowd out the rest
    const best = Math.min(...pool.map(rank)), top = pool.filter((c) => rank(c) === best), packs = [...new Set(top.map((c) => c.pack))], k = packs[this.rnd(packs.length)], from = top.filter((c) => c.pack === k);
    return from[this.rnd(from.length)];
  }
  deal(c, now) {
    const s = this.s;
    s.r = { ch: c.id, p: c.make ? c.make(this.rng) : {}, in: s.players.map((p) => p.id), ready: [], bets: {}, res: {}, step: null };
    this.set('card', 0, now);
    this.emit('card', { ch: c.id });
  }
  betKind(c = this.ch()) { return !this.s.settings.bets ? null : c.bet ? 'near' : ['find', 'bring', 'last', 'report', 'plate'].includes(c.kind) ? 'who' : null; }
  begin(now) {
    const s = this.s, r = s.r, c = this.ch(), l = this.here();
    s.used = s.used.filter((x) => x !== c.id); s.used.push(c.id);
    r.in = l; this.emit('begin', { ch: c.id });
    if (SOLO.includes(c.kind)) { this.set('play', SOLO_MS, now); if (c.kind === 'number') r.tries = {}; } else if (['find', 'bring', 'report', 'last'].includes(c.kind)) this.set('play', c.time * 1000, now);
    else if (c.kind === 'buzzer' || c.kind === 'word') {
      r.imp = this.shuffle(l).slice(0, l.length > 8 ? 2 : 1); r.votes = {}; r.order = this.shuffle(l);
      if (c.kind === 'word') { const cats = Object.keys(WORDS); r.cat = cats[this.rnd(cats.length)]; const w = this.shuffle(WORDS[r.cat]); r.word = w[0]; r.opts = this.shuffle(w.slice(0, 6)); this.set('play', 0, now); r.step = 'talk'; } else {
        const w = this.shuffle([1.5, 2, 2.5, 3, 3.5, 4, 5, 6]); r.word = w[0]; r.opts = w.slice(0, 6).sort((a, b) => a - b); r.step = 'turns'; r.turn = 0; this.set('play', TURN_MS * 1.5, now);
      }
    } else if (c.kind === 'plate') {
      const names = Object.keys(PLATES), n = Math.min(16, l.length * 3 + 2);
      r.theme = names[this.rnd(names.length)]; r.lots = this.shuffle(PLATES[r.theme]).slice(0, n); r.i = 0; r.votes = {};
      r.money = Object.fromEntries(l.map((id) => [id, MONEY])); r.plates = Object.fromEntries(l.map((id) => [id, []]));
      r.step = 'lot'; r.price = 0; r.by = null; this.set('play', LOT_MS, now);
    } else { r.step = 'bid'; r.alive = this.shuffle(l); r.cur = -1; r.by = null; r.turn = 0; r.judge = {}; this.set('play', TURN_MS, now); }
  }

  // ---------- actions ----------
  handle(pid, a, now) {
    const s = this.s, host = pid === s.host, r = s.r;
    if (!this.p(pid)) return no('You are not in this room.');
    switch (a?.type) {
      case 'settings': return host && s.phase === 'lobby' ? this.settings(a.patch || {}) : no('Only the host can do that.');
      case 'items': if (!Array.isArray(a.has)) return no('?'); this.p(pid).has = Object.keys(ITEMS).filter((k) => a.has.includes(k)); return ok;
      case 'leave': return host ? no('The host closes the room instead.') : this.drop(pid, now);
      case 'kick': return host && a.target !== pid && this.p(a.target) ? this.drop(a.target, now) : no('Only the host can do that.');
      case 'start':
        if (!host || !['lobby', 'over'].includes(s.phase)) return no('Only the host can start.');
        if (this.blocker()) return no(this.blocker());
        s.no = 0; s.st = {}; s.score = Object.fromEntries(s.players.map((p) => [p.id, 0])); this.emit('start'); this.next(now); return ok;
      case 'lobby': if (!host || s.phase !== 'over') return no('?'); s.phase = 'lobby'; s.r = null; s.no = 0; this.clock(0, now); return ok;
      case 'end': if (!host || ['lobby', 'over'].includes(s.phase)) return no('?'); this.finish(now); return ok;
      case 'swap': {
        if (!host || s.phase !== 'card') return no('Only the host can change it.');
        const c = a.id ? byId(a.id) : this.choose(r.ch);
        if (!c || this.why(c)) return no('You cannot play that one now.');
        this.deal(c, now); return ok;
      }
      case 'go': if (!host || s.phase !== 'card') return no('?'); this.begin(now); return ok;
      case 'next': if (!host || s.phase !== 'result') return no('?'); this.next(now); return ok;
      case 'skip': if (!host || !['play', 'check', 'vote', 'last'].includes(s.phase)) return no('?'); this.timeout(now); return ok;
      default: break;
    }
    if (!r || !r.in.includes(pid)) return no('You join in the next round.');
    const c = this.ch(), res = this.play(pid, a, now, r, c, s);
    if (res.ok) this.advance(now);
    return res;
  }
  settings(x) {
    const t = this.s.settings;
    if (ROUNDS.includes(x.rounds)) t.rounds = x.rounds;
    if (['room', 'far'].includes(x.place)) t.place = x.place;
    if (typeof x.bets === 'boolean') t.bets = x.bets;
    if (Array.isArray(x.packs)) t.packs = Object.keys(PACKS).filter((k) => x.packs.includes(k));
    if (Array.isArray(x.off)) t.off = CHALLENGES.map((c) => c.id).filter((k) => x.off.includes(k));
    if (typeof x.forfeit === 'string') t.forfeit = x.forfeit.trim().slice(0, 90);
    return ok;
  }
  play(pid, a, now, r, c, s) {
    const l = this.here(), others = l.filter((x) => x !== pid);
    if (s.phase === 'card') {
      if (a.type !== 'ready' || r.ready.includes(pid)) return no('Already set.');
      const k = this.betKind(c);
      r.bets[pid] = k === 'near' && [0, 1, 2].includes(a.bet) ? a.bet : k === 'who' && l.includes(a.bet) ? a.bet : null;
      r.ready.push(pid); this.emit('ready', { by: pid }); return ok;
    }
    if (s.phase === 'play') {
      if (SOLO.includes(c.kind) || c.kind === 'report') {
        if (r.res[pid]) return no('You had your go.');
        if (c.kind === 'number') {
          const n = Math.round(fin(a.n) ?? 0), t = (r.tries[pid] ||= []);
          if (a.type !== 'guess' || n < 1 || n > 100) return no('A number from 1 to 100.');
          t.push([n, Math.sign(r.p.target - n)]);
          if (n === r.p.target) { r.res[pid] = { v: t.length, ms: now - (s.endsAt - s.total) }; this.emit('in', { by: pid }); }
          return ok;
        }
        if (a.type !== 'sub') return no('?');
        const v = c.kind === 'colour' ? (Array.isArray(a.v) && a.v.length === 3 && a.v.every((x) => fin(x) != null) ? a.v.map(Math.round) : null) : fin(a.v);
        r.res[pid] = v == null || (c.kind !== 'colour' && (v < 0 || v > 1e5)) ? { v: null, early: !!a.early } : { v };
        this.emit('in', { by: pid }); return ok;
      }
      if (c.kind === 'find' || c.kind === 'bring') {
        if (a.type !== 'found' || r.res[pid]) return no('Already found.');
        r.res[pid] = { v: Math.max(0, fin(a.ms) ?? now - (s.endsAt - s.total)) }; this.emit('found', { by: pid }); return ok;
      }
      if (c.kind === 'last') { if (a.type !== 'out' || r.res[pid]) return no('?'); r.res[pid] = { v: now - (s.endsAt - s.total) }; this.emit('out', { by: pid }); return ok; }
      if (r.step === 'talk') { if (a.type !== 'ready' || r.ready2?.includes(pid)) return no('?'); (r.ready2 ||= []).push(pid); return ok; }
      if (r.step === 'turns') {
        if (a.type !== 'sub' || r.order[r.turn] !== pid) return no('Not your turn.');
        r.res[pid] = { v: fin(a.v) }; this.emit('pressed', { by: pid }); this.nextTurn(now); return ok;
      }
      if (r.step === 'lot') {
        const n = Math.round(fin(a.n) ?? 0);
        if (a.type !== 'bid') return no('?');
        if (r.plates[pid].length >= PLATE_MAX) return no('Your plate is full.');
        if (r.by === pid) return no('You already have the highest bid.');
        if (n <= r.price) return no('Someone was faster. Bid higher.');
        if (n > r.money[pid]) return no('You do not have that much.');
        r.price = n; r.by = pid; this.emit('bid', { by: pid, n });
        if (s.endsAt - now < AFTER_BID_MS) this.clock(AFTER_BID_MS, now);
        return ok;
      }
      if (r.step === 'bid') {
        if (r.alive[r.turn] !== pid) return no('Not your turn.');
        if (a.type === 'drop') { this.fold(now); return ok; }
        const i = Math.round(fin(a.i) ?? -1);
        if (a.type !== 'raise' || i <= r.cur || i >= STEPS[c.kind].length) return no('Promise more than that.');
        r.cur = i; r.by = pid; this.emit('raise', { by: pid, i });
        if (r.alive.length === 1 || i === STEPS[c.kind].length - 1) this.prove(now, pid); else { r.turn = (r.turn + 1) % r.alive.length; this.clock(TURN_MS, now); }
        return ok;
      }
      if (r.step === 'prove') {
        if (r.by !== pid || a.type !== 'sub') return no('?');
        if (c.kind === 'name') { this.toJudge(now); return ok; }
        const v = fin(a.v); r.res[pid] = { v }; this.settleBid(v != null && Math.abs(v - r.p.target) <= STEPS.bidstop[r.cur] + 1e-9, now); return ok;
      }
      if (r.step === 'judge') { if (a.type !== 'judge' || pid === r.by || pid in r.judge) return no('?'); r.judge[pid] = !!a.ok; return ok; }
      return no('?');
    }
    if (s.phase === 'check') {
      if (a.type === 'obj' && others.includes(a.target) && r.res[a.target]) { const o = (r.obj[a.target] ||= []), i = o.indexOf(pid); if (i < 0) o.push(pid); else o.splice(i, 1); return ok; }
      if (a.type === 'fair' && !r.fair.includes(pid)) { r.fair.push(pid); return ok; }
      return no('?');
    }
    if (s.phase === 'vote') {
      if (a.type !== 'vote' || !others.includes(a.target) || pid in r.votes || !this.votable().includes(a.target)) return no('Pick someone else.');
      r.votes[pid] = a.target; this.emit('voted', { by: pid }); return ok;
    }
    if (s.phase === 'last') {
      if (a.type !== 'pick' || r.caught !== pid || !r.opts.includes(a.word)) return no('?');
      r.guess = a.word; this.settleImp(now); return ok;
    }
    return no('?');
  }
  votable() { const r = this.s.r, l = this.here(); return r.plates ? l.filter((id) => r.plates[id].length) : r.imp ? l : l.filter((id) => r.res[id]); }

  // ---------- moving on ----------
  tick(now) { if (!this.s.endsAt || now < this.s.endsAt) return false; this.timeout(now); return true; }
  // everyone has done their part?
  advance(now) {
    const s = this.s, r = s.r, l = r ? this.here() : [], c = this.ch();
    if (s.phase === 'card' && l.every((id) => r.ready.includes(id))) return this.begin(now);
    if (s.phase === 'play') {
      if (!r.step && c.kind === 'last') { if (l.filter((id) => !r.res[id]).length <= 1) this.timeout(now); } else if (!r.step || r.step === 'enter') { if (l.every((id) => r.res[id])) this.timeout(now); } else if (r.step === 'talk' && l.every((id) => r.ready2?.includes(id))) this.timeout(now);
      else if (r.step === 'judge' && l.every((id) => id === r.by || id in r.judge)) this.timeout(now);
      else if (r.step === 'lot' && !l.some((id) => id !== r.by && this.canBid(id))) this.timeout(now); // nobody can go higher
    } else if (s.phase === 'check' && l.every((id) => r.fair.includes(id))) this.timeout(now);
    else if (s.phase === 'vote' && l.every((id) => id in r.votes || !this.votable().some((x) => x !== id))) this.timeout(now);
  }
  canBid(id) { const r = this.s.r; return r.plates[id].length < PLATE_MAX && r.money[id] > r.price; }
  timeout(now) {
    const s = this.s, r = s.r, c = this.ch(), l = this.here();
    if (s.phase === 'play') {
      if (SOLO.includes(c.kind)) return this.settleSolo(now);
      if (c.kind === 'bring') return this.votable().length > 1 && l.length > 2 ? (r.votes = {}, this.emit('vote'), this.set('vote', VOTE_MS, now)) : this.settleSolo(now);
      // time is up for doing it: now everyone gets time to measure and type
      if (c.kind === 'report' && !r.step && l.some((id) => !r.res[id])) { r.step = 'enter'; this.emit('timeup'); return this.clock(ENTER_MS, now); }
      if (['find', 'report', 'last'].includes(c.kind)) {
        if (!l.some((id) => r.res[id]?.v != null)) return this.settleSolo(now);
        r.obj = {}; r.fair = []; this.emit('check'); return this.set('check', CHECK_MS, now);
      }
      if (r.step === 'talk') { this.emit('vote'); return this.set('vote', VOTE_MS, now); }
      if (r.step === 'turns') { r.res[r.order[r.turn]] ||= { v: null }; return this.nextTurn(now); }
      if (r.step === 'lot') {
        if (r.by && this.p(r.by)) { r.money[r.by] -= r.price; r.plates[r.by].push([r.lots[r.i], r.price]); this.emit('sold', { by: r.by, n: r.price }); } else { r.by = null; this.emit('unsold'); }
        r.step = 'sold'; return this.clock(SOLD_MS, now);
      }
      if (r.step === 'sold') {
        r.i++; r.price = 0; r.by = null; r.step = 'lot';
        if (r.i < r.lots.length && l.some((id) => this.canBid(id))) return this.clock(LOT_MS, now);
        r.step = null; r.lotsOver = true;
        return this.votable().length > 1 && l.length > 2 ? (this.emit('vote'), this.set('vote', VOTE_MS, now)) : this.settleVotes(now);
      }
      if (r.step === 'bid') return this.fold(now);
      if (r.step === 'prove') return c.kind === 'name' ? this.toJudge(now) : this.settleBid(false, now);
      if (r.step === 'judge') { const v = l.filter((id) => id !== r.by && id in r.judge).map((id) => r.judge[id]); return this.settleBid(v.filter(Boolean).length * 2 >= v.length, now); }
    }
    if (s.phase === 'check') return this.settleSolo(now);
    if (s.phase === 'vote') return r.imp ? this.countImp(now) : this.settleVotes(now);
    if (s.phase === 'last') return this.settleImp(now);
  }
  nextTurn(now) {
    const r = this.s.r;
    do r.turn++; while (r.turn < r.order.length && !this.p(r.order[r.turn]));
    if (r.turn < r.order.length) return this.clock(TURN_MS * 1.5, now);
    this.emit('vote'); this.set('vote', VOTE_MS * 1.5, now);
  }
  fold(now) {
    const r = this.s.r, id = r.alive.splice(r.turn, 1)[0];
    this.emit('fold', { by: id });
    if (r.turn >= r.alive.length) r.turn = 0;
    if (r.alive.length === 1 && (r.by || r.cur < 0)) { if (r.cur < 0) r.cur = 0; this.prove(now, r.alive[0]); } else if (!r.alive.length) this.settleBid(null, now); else this.clock(TURN_MS, now);
  }
  prove(now, id) { const r = this.s.r; r.by = id; r.step = 'prove'; this.emit('prove', { by: id }); this.clock(this.ch().kind === 'name' ? PROVE_MS + LEAD_MS : 45000, now); }
  toJudge(now) { const r = this.s.r; r.step = 'judge'; this.emit('check'); this.clock(LAST_MS, now); }

  // ---------- scoring ----------
  gain(id, n, why) { if (!n || !this.p(id)) return; const r = this.s.r; (r.gain[id] ||= []).push([n, why]); this.s.score[id] = (this.s.score[id] || 0) + n; }
  // how far off, always "lower is better"; null = no result
  errOf(id) {
    const r = this.s.r, c = this.ch(), x = r.res[id];
    if (c.kind === 'last') return x ? -x.v : -1e9;
    if (!x || x.v == null) return null;
    if (r.obj?.[id] && r.obj[id].length * 2 > this.here().length - 1) { x.void = true; return null; }
    if (c.kind === 'colour') return colourGap(x.v, r.p.target);
    if (c.better === 'low' || c.kind === 'find') return x.v;
    if (c.better === 'high') return x.v > 0 ? -x.v : null;
    return Math.round(Math.abs(x.v - (r.p.target ?? 0)) * 1000) / 1000;
  }
  settleSolo(now) {
    const c = this.ch(), r = this.s.r;
    if (c.kind === 'last') for (const id of this.here()) if (r.obj?.[id]?.length * 2 > this.here().length - 1 && r.res[id]) r.res[id].void = true;
    this.places(this.here().map((id) => { const err = r.res[id]?.void && c.kind === 'last' ? null : this.errOf(id); return { id, v: r.res[id]?.v ?? null, err, void: !!r.res[id]?.void, early: !!r.res[id]?.early, tie: c.kind === 'number' ? r.res[id]?.ms || 0 : 0 }; }), now);
  }
  settleVotes(now) {
    const r = this.s.r, n = {}; Object.values(r.votes || {}).forEach((id) => { n[id] = (n[id] || 0) + 1; });
    this.places(this.here().map((id) => ({ id, v: n[id] || 0, err: n[id] ? -n[id] : null, tie: 0 })), now);
  }
  // 5, 3 and 1 points; equal results share a place
  places(l, now) {
    const s = this.s, r = s.r, c = this.ch(), k = this.betKind();
    r.gain = {};
    l.sort((a, b) => (a.err ?? 1e12) - (b.err ?? 1e12) || a.tie - b.tie);
    l.forEach((x, i) => { const q = l[i - 1]; x.place = x.err == null ? 0 : q && q.err === x.err && q.tie === x.tie ? q.place : i + 1; if (x.place) this.gain(x.id, PTS[x.place - 1], x.place); if (x.place === 1) this.stat(x.id).wins++; });
    for (const x of l) {
      const b = r.bets[x.id];
      if (c.bet && x.err != null) { const near = x.err / (c.bet[0] || 1), st = this.stat(x.id); if (st.near == null || near < st.near) st.near = near; }
      if (k === 'near' && b != null) { x.bet = b; x.hit = x.err != null && x.err <= c.bet[b] + 1e-9; }
      if (k === 'who' && b != null) { x.bet = b; x.hit = l.find((y) => y.id === b)?.place === 1; }
      if (x.bet != null) { const n = k === 'near' ? (x.hit ? BET_PTS[b] : -1) : x.hit ? 1 : 0; this.gain(x.id, n, 'bet'); this.stat(x.id).bet += n; }
    }
    r.rank = l; this.result(now);
  }
  settleBid(won, now) {
    const r = this.s.r; r.gain = {}; r.won = won;
    if (won) { this.gain(r.by, 3, 'bida'); this.stat(r.by).wins++; } else if (won === false) for (const id of this.here()) if (id !== r.by) this.gain(id, 1, 'bida');
    this.result(now);
  }
  countImp(now) {
    const r = this.s.r, n = {}; Object.values(r.votes).forEach((id) => { n[id] = (n[id] || 0) + 1; });
    const max = Math.max(0, ...Object.values(n)), top = Object.keys(n).filter((id) => n[id] === max);
    r.top = top.length === 1 ? top[0] : null; r.caught = r.imp.includes(r.top) ? r.top : null;
    if (r.caught && this.p(r.caught)) { this.emit('caught', { by: r.caught }); return this.set('last', LAST_MS, now); }
    this.settleImp(now);
  }
  settleImp(now) {
    const r = this.s.r; r.gain = {}; r.right = r.guess != null && r.guess === r.word;
    for (const [id, t] of Object.entries(r.votes)) if (r.imp.includes(t) && !r.imp.includes(id)) this.gain(id, 1, 'vote');
    for (const id of r.imp) if (!r.caught) { this.gain(id, 2, 'escape'); if (this.p(id)) this.stat(id).wins++; } else if (id === r.caught && r.right) this.gain(id, 1, 'word');
    this.result(now);
  }
  result(now) { this.set('result', 0, now); this.emit('result', { win: this.s.r.rank?.filter((x) => x.place === 1).map((x) => x.id) || [] }); }
  finish(now) { this.set('over', 0, now); this.s.r = null; this.emit('over'); }
  drop(id, now) {
    const s = this.s, r = s.r;
    if (r?.step === 'bid' && s.phase === 'play' && r.alive.includes(id)) { const i = r.alive.indexOf(id), was = r.turn; r.turn = i; const cur = r.alive[was]; if (r.by === id) { r.by = null; r.cur = Math.max(-1, r.cur - 1); } this.fold(now); if (r.step === 'bid' && cur !== id) r.turn = Math.max(0, r.alive.indexOf(cur)); }
    s.players = s.players.filter((p) => p.id !== id); delete s.score[id];
    if (!r || ['lobby', 'over'].includes(s.phase)) return ok;
    if (s.players.length < 2) { this.finish(now); return ok; }
    if (s.phase === 'play' && r.step === 'turns' && r.order[r.turn] === id) this.nextTurn(now);
    else if (s.phase === 'play' && ['prove', 'judge'].includes(r.step) && r.by === id) this.settleBid(null, now);
    else if (s.phase === 'last' && r.caught === id) this.settleImp(now);
    else { if (r.step === 'lot' && r.by === id) { r.by = null; r.price = 0; } this.advance(now); }
    return ok;
  }

  // ---------- what one phone may know ----------
  viewFor(pid) {
    const s = this.s, r = s.r, me = this.p(pid);
    if (!me) return null;
    const v = { phase: s.phase, code: s.code, host: s.host, isHost: pid === s.host, settings: s.settings, no: s.no, total: s.settings.rounds, players: s.players.map((p) => ({ id: p.id, name: p.name, emoji: p.emoji, bot: p.bot, score: s.score[p.id] || 0 })), items: this.items(), has: me.has, blocker: s.phase === 'lobby' || s.phase === 'over' ? this.blocker() : null, count: this.playable().length };
    if (s.phase === 'over') v.st = s.st;
    if (!r) return v;
    const c = this.ch(), end = s.phase === 'result', p = { ...r.p };
    if (c.secret === true && !end) delete p.target;
    if (s.phase === 'card') for (const k of Object.keys(p)) if (!(k === 'target' && c.goal && c.goal({ target: 1 }) !== c.goal({ target: 2 }))) delete p[k]; // the target only when the card names it
    v.r = { ch: r.ch, p, step: r.step, inIt: r.in.includes(pid), in: this.here(), ready: r.ready, bk: this.betKind(), myBet: r.bets[pid] ?? null, done: this.here().filter((id) => r.res[id]), mine: r.res[pid] || null };
    const o = v.r;
    if (r.tries && r.tries[pid]) o.tries = r.tries[pid];
    if (['find', 'bring', 'last'].includes(c.kind) || s.phase === 'check') o.res = r.res;
    if (r.obj) { o.obj = r.obj; o.fair = r.fair; }
    if (r.imp) {
      o.order = r.order; o.turn = r.turn; o.res = r.res; o.ready2 = r.ready2 || []; o.isImp = r.imp.includes(pid) && r.in.includes(pid); o.imps = r.imp.length; o.cat = r.cat; o.voted = Object.keys(r.votes);
      if (r.in.includes(pid) && !o.isImp) o.word = r.word;
      if (s.phase === 'last' || end) { o.votes = r.votes; o.caught = r.caught; o.top = r.top; if (r.caught === pid) o.opts = r.opts; }
      if (end) { o.word = r.word; o.imp = r.imp; o.guess = r.guess; o.right = r.right; }
    }
    if (r.plates) { Object.assign(o, { theme: r.theme, lot: r.lots[r.i], i: r.i, n: r.lots.length, price: r.price, by: r.by, money: r.money, plates: r.plates, voted: Object.keys(r.votes) }); }
    if (c.kind === 'bring' && r.votes) o.voted = Object.keys(r.votes);
    if (r.alive) { Object.assign(o, { alive: r.alive, turnId: r.alive[r.turn], cur: r.cur, by: r.by, judged: Object.keys(r.judge), won: r.won }); if (r.step !== 'bid') o.res = r.res; }
    if (end) { o.rank = r.rank; o.gain = r.gain; }
    return v;
  }
}
