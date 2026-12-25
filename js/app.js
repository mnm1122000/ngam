// NGAM! — app: networking, host loop and screens. Rules live in engine.js, the challenge list in challenges.js,
// and everything you play with your fingers in play.js.
import { Game, MAX_PLAYERS, ROUNDS, STEPS, BET_PTS, PLATE_MAX } from './engine.js?v=1';
import { CHALLENGES, PACKS, ITEMS, byId } from './challenges.js?v=1';
import * as net from './net.js?v=1';
import { sfx, vibrate } from './sfx.js?v=1';
import { openCrop } from './crop.js?v=1';
import { think } from './bots.js?v=1';
import { arena, valueText, dialHTML } from './play.js?v=1';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const params = new URLSearchParams(location.search);
const DEV = params.has('dev');
const SLOT = params.get('slot') ? '_' + params.get('slot') : '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const CODE_ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const genCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => CODE_ALPHA[b % CODE_ALPHA.length]).join('');
const store = {
  get(k, d = null) { try { const v = localStorage.getItem('ngam_' + k + SLOT); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem('ngam_' + k + SLOT, JSON.stringify(v)); } catch (_) {} },
  del(k) { try { localStorage.removeItem('ngam_' + k + SLOT); } catch (_) {} },
};
const AV = ['#e4261c', '#1f6fd6', '#0c8a5b', '#8a3ec9', '#e0488a', '#e8730c', '#0b8fa3', '#7a4a21'];
const ICO = {
  sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M5 18l5-5 3 3 2-2 4 4"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 12v7h14v-7"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V5a1 1 0 0 1 1-1h9"/>',
  book: '<path d="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z"/>',
  tick: '<path d="M4 13l5 5L20 6"/>',
  cross: '<path d="M6 6l12 12M18 6L6 18"/>',
  shuffle: '<path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c2 0 3-1.5 4-3M13 9c1-1.3 2-2 4-2h3"/><path d="M17 4l3 3-3 3M17 14l3 3-3 3"/>',
  skip: '<path d="M5 5l9 7-9 7zM18 5v14"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1"/>',
};
const ico = (k) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;

let toastTimer = null;
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}
function netBanner(msg) { const n = $('#net'); n.classList.toggle('hidden', !msg); if (msg) n.textContent = msg; }

const App = {
  mode: null, code: null, me: null, bus: null, game: null, hostKeys: null, pubs: {}, keyP: {}, chain: {}, seen: {}, lastSent: {},
  ident: null, hostKey: null, hostPub: null, view: null, lastViewAt: 0, endAt: 0, has: store.get('has', []),
  profile: (() => { const p = store.get('profile', { name: '' }); if (!/^c\d$/.test(p.emoji || '')) p.emoji = 'c' + Math.floor(Math.random() * 8); return p; })(),
  screen: 'home', data: {}, avatars: {}, shots: {}, bet: null, ar: null,
};
const P = (id) => App.view && App.view.players.find((p) => p.id === id);
const nameOf = (id) => (id === App.me ? 'You' : P(id)?.name || 'Someone');

// ======================================================================
// photos: faces, and the snapshots that prove a find when people play far apart
// ======================================================================
const avColor = (key) => AV[Number((/^c(\d)$/.exec(key || '') || [0, 0])[1]) % AV.length];
function avHTML(id, cls = '') {
  const p = P(id), img = id === App.me ? App.profile.photo || App.avatars[id] : App.avatars[id];
  const name = id === App.me ? App.profile.name : p?.name || '';
  return img ? `<i class="av ${cls}" style="background-image:url('${img}')"></i>` : `<i class="av ${cls}" style="background-color:${avColor(p?.emoji)}">${esc((name.trim()[0] || '?').toUpperCase())}</i>`;
}
const publishPhoto = () => App.bus && App.me && App.bus.publish('av/' + App.me, App.profile.photo ? { img: App.profile.photo } : null, { retain: true });
const okImg = (d) => d && typeof d.img === 'string' && /^data:image\/(jpeg|png);base64,[\w+/=]+$/.test(d.img) && d.img.length < 60000;
function onAvatar(d, id) {
  if (id.endsWith('~p')) { // a proof photo, only good for the round it was taken in
    const who = id.slice(0, -2); if (okImg(d)) App.shots[who] = { img: d.img, no: d.no }; else delete App.shots[who];
    render(); return;
  }
  if (d ? d.img === App.avatars[id] : !(id in App.avatars)) return; // same photo again (another relay)
  if (okImg(d)) App.avatars[id] = d.img; else if (!d) delete App.avatars[id]; else return;
  R.cache = {}; render();
}
async function onPicked(file) {
  if (!file) return;
  const url = URL.createObjectURL(file);
  const out = await openCrop(url);
  URL.revokeObjectURL(url);
  if (!out) return;
  App.profile.photo = out.photo; store.set('profile', App.profile);
  publishPhoto(); R.key = null; render();
}
for (const id of ['#filePick', '#camPick']) $(id).addEventListener('change', (e) => { onPicked(e.target.files[0]); e.target.value = ''; });
const shotOf = (id) => { const s = App.shots[id]; return s && s.no === App.view.no + App.view.r.ch ? s.img : null; };
$('#shotPick').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const url = URL.createObjectURL(f), img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 420 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    let q = 0.7, out; do { out = c.toDataURL('image/jpeg', q); q -= 0.12; } while (out.length > 55000 && q > 0.1);
    const d = { img: out, no: App.view.no + App.view.r.ch }; App.shots[App.me] = d; App.bus.publish(`av/${App.me}~p`, d, { retain: true }); App.shotOut = true;
    foundIt();
  } catch (_) { toast('That photo did not work. Try again.'); }
});

// ======================================================================
// wake lock + audio unlock
// ======================================================================
let wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (_) {}
}
for (const ev of ['touchend', 'click', 'keydown']) document.addEventListener(ev, () => { if (!sfx.ready || (sfx.mediaEl && sfx.mediaEl.paused)) sfx.unlock(); keepAwake(); }, true);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  keepAwake(); if (sfx.ctx) sfx.unlock();
  if (App.mode === 'client' && App.bus) sendHost({ type: 'sync' });
});
function testSound() {
  sfx.unlock(); if (sfx.muted) sfx.setMuted(false);
  setTimeout(() => sfx.play('ngam'), 80); vibrate([120, 60, 120]);
  setTimeout(() => toast(sfx.ready ? 'Sound is ON. Hear nothing? Raise the media volume and turn Silent mode off.' : 'Sound is blocked. Tap again.', 5000), 700);
}

// ======================================================================
// HOST (this phone runs the rules, and plays too)
// ======================================================================
async function hostCreate() {
  Object.assign(App, { mode: 'host', code: genCode(), me: 'h_' + rid(8), hostKeys: await net.genKeys() });
  App.game = Game.create(App.code, { id: App.me, name: App.profile.name, emoji: App.profile.emoji });
  App.game.handle(App.me, { type: 'settings', patch: store.get('settings', {}) }, Date.now());
  App.game.handle(App.me, { type: 'items', has: App.has }, Date.now());
  App.bus = new net.Bus(App.code); await App.bus.connectAll(0); await hostWire();
}
async function hostResume(saved) {
  Object.assign(App, { mode: 'host', code: saved.code, me: saved.me, hostKeys: saved.hostKeys, pubs: saved.pubs || {}, game: new Game(saved.state) });
  App.bus = new net.Bus(App.code); await App.bus.connectAll(saved.broker ?? 0); await hostWire();
}
async function hostWire() {
  const bus = App.bus;
  bus.onStatus = (s) => netBanner(s === 'online' ? null : 'Connection lost. Reconnecting…');
  await bus.subscribe('up', onHostUp); await bus.subscribe('av/+', onAvatar);
  publishMeta(true); publishPhoto();
  store.set('last', { code: App.code, host: true, at: Date.now() });
  clearInterval(App.loop); clearInterval(App.beat);
  App.loop = setInterval(hostTick, 60); App.beat = setInterval(() => broadcast(true), 4000);
  afterChange();
}
function publishMeta(force = false) {
  const open = App.game.s.phase === 'lobby';
  if (!force && App._metaOpen === open && Date.now() - (App._metaAt || 0) < 60000) return;
  App._metaOpen = open; App._metaAt = Date.now();
  App.bus.publish('meta', { v: 1, pub: App.hostKeys.pub, open, at: Date.now() }, { retain: true });
}
function keyFor(pid) {
  if (!App.keyP[pid] && App.pubs[pid]) App.keyP[pid] = net.deriveKey(App.hostKeys.priv, App.pubs[pid]);
  return App.keyP[pid] || null;
}
async function onHostUp(data) {
  if (!data || typeof data.pid !== 'string' || data.pid.length > 40 || data.pid === App.me) return;
  const pid = data.pid, g = App.game;
  const reject = (reason) => App.bus.publish('dn/' + pid, { t: 'reject', reason });
  if (data.t === 'hello') {
    if (!data.pub || !data.pub.x) return;
    const known = App.pubs[pid];
    if (known && (known.x !== data.pub.x || known.y !== data.pub.y)) return reject('This identity is already in use.');
    if (!g.p(pid) && g.s.players.length >= MAX_PLAYERS) return reject('The room is full.');
    if (!known) { App.pubs[pid] = data.pub; saveHost(); }
    keyFor(pid); return;
  }
  if (data.t !== 'm') return;
  const kp = keyFor(pid);
  if (!kp) { App.bus.publish('dn/' + pid, { t: 'who' }); return; }
  let msg; try { msg = await net.unseal(await kp, data); } catch (_) { return; }
  App.seen[pid] = Date.now();
  if (msg.type === 'join') {
    const res = g.addPlayer({ id: pid, name: msg.name, emoji: msg.emoji });
    if (!res.ok) { sendTo(pid, { type: 'error', error: res.error, fatal: true }); return; }
    afterChange(); sendView(pid, true);
  } else if (msg.type === 'sync') sendView(pid, true);
  else if (msg.type === 'ping') { if (!App.lastSent[pid]) sendView(pid, true); } else if (msg.type === 'act') {
    if (!g.p(pid)) return;
    const res = g.handle(pid, msg.a || {}, Date.now());
    if (!res.ok && res.error && res.error !== '?') sendTo(pid, { type: 'error', error: res.error });
    afterChange();
  }
}
// messages to one phone are sealed and sent strictly in order
function sendTo(pid, obj) {
  const kp = keyFor(pid);
  if (!kp) return Promise.resolve();
  const p = (App.chain[pid] || Promise.resolve()).then(async () => {
    const sealed = await net.seal(await kp, obj);
    App.bus && App.bus.publish('dn/' + pid, { t: 'm', ...sealed });
  }).catch(() => {});
  App.chain[pid] = p;
  return p;
}
function decorate(v) { const now = Date.now(); v.players.forEach((p) => { p.online = !!p.bot || p.id === App.me || !!(App.seen[p.id] && now - App.seen[p.id] < 16000); }); return v; }
// phones don't share a clock, so a view carries "milliseconds left", not a time of day
const leftNow = () => (App.game.s.endsAt ? Math.max(0, App.game.s.endsAt - Date.now()) : 0);
const packed = (id) => { const v = App.game.viewFor(id); return v && { ...decorate(v), left: leftNow(), span: App.game.s.total, tk: App.game.s.endsAt }; };
function sendView(pid, force = false) {
  const v = App.game.viewFor(pid);
  if (!v) return;
  const key = JSON.stringify(decorate(v)) + App.game.s.endsAt;
  if (!force && App.lastSent[pid] === key) return;
  App.lastSent[pid] = key; sendTo(pid, { type: 'view', v: packed(pid) });
}
const others = () => App.game.s.players.filter((p) => !p.bot && p.id !== App.me);
function broadcast(force = false) { if (!App.game) return; for (const p of others()) sendView(p.id, force); if (force) publishMeta(); }
let saveTimer = null;
function saveHost() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { if (App.game) store.set('host', { code: App.code, me: App.me, hostKeys: App.hostKeys, pubs: App.pubs, state: App.game.s, broker: App.bus ? App.bus.brokerIdx : 0, savedAt: Date.now() }); }, 300);
}
function afterChange() {
  const g = App.game;
  if (!g) return;
  for (const e of g.drainEvents()) { App.bus.publish('fx', e, { qos: 0 }); setTimeout(() => onFx(e), 0); } // events never carry a role or a secret
  saveHost(); publishMeta(); broadcast(); applyView(packed(App.me));
}
function hostTick() {
  const g = App.game, now = Date.now();
  if (!g) return;
  if (g.tick(now)) afterChange();
  if (DEV) for (const b of g.s.players) if (b.bot) think(g.viewFor(b.id), b.id, now, (App.mem ||= {})[b.id] ||= {}, (a) => { if (App.game === g) { g.handle(b.id, a, Date.now()); afterChange(); } });
}
function addBot() {
  const used = new Set(App.game.s.players.map((p) => p.name)), name = ['Ali', 'Badrul', 'Chloe', 'Dina', 'Eiman', 'Farah', 'Ganesh', 'Hana', 'Irfan', 'Jia', 'Kumar'].find((n) => !used.has(n)) || 'Bot';
  App.game.addPlayer({ id: 'b_' + rid(6), name, emoji: 'c' + Math.floor(Math.random() * 8), bot: true }); afterChange();
}
async function closeRoom() {
  if (App.mode !== 'host') return;
  for (const p of others()) sendTo(p.id, { type: 'error', error: 'The host closed the room.', fatal: true });
  App.bus.publish('meta', null, { retain: true });
  for (const p of App.game.s.players) { App.bus.publish('av/' + p.id, null, { retain: true }); if (App.shots[p.id]) App.bus.publish(`av/${p.id}~p`, null, { retain: true }); }
  store.del('host'); store.del('last'); await sleep(900); teardown();
}

// ======================================================================
// PLAYER
// ======================================================================
async function clientJoin(code, preferredBroker = null) {
  App.mode = 'client'; App.code = code;
  go('connecting', { msg: `Looking for room ${code}…` });
  const attempt = App.attempt = (App.attempt || 0) + 1;
  const found = await net.findLobby(code, preferredBroker, undefined, () => App.mode === 'client' && App.attempt === attempt);
  if (App.mode !== 'client' || App.attempt !== attempt) { found?.bus.close(); return; } // cancelled, or searching again
  if (!found) { App.mode = null; go('home', { code }); toast('Room not found. Check the code.'); return; }
  App.bus = found.bus;
  let ident = store.get('id_' + code);
  if (!ident) { ident = { pid: 'p_' + rid(10), keys: await net.genKeys() }; store.set('id_' + code, ident); }
  App.ident = ident; App.me = ident.pid; App.hostPub = found.meta.pub;
  App.hostKey = await net.deriveKey(ident.keys.priv, found.meta.pub);
  const bus = App.bus;
  bus.onStatus = (s) => { if (s === 'online') { netBanner(null); clientHello(); } else netBanner('Connection lost. Reconnecting…'); };
  await bus.subscribe('dn/' + App.me, onClientDn);
  bus.onLine = () => { if (!App.view && App.mode === 'client' && App.bus === bus) clientHello(); };
  await bus.subscribe('av/+', onAvatar);
  await bus.subscribe('fx', (e) => { if (e && typeof e.type === 'string' && App.view) onFx(e); });
  await bus.subscribe('meta', async (m) => {
    if (!m) { if (App.view && App.mode === 'client') { toast('The host closed the room.', 3500); store.del('last'); teardown(); } return; }
    if (m.pub && m.pub.x !== App.hostPub.x) { App.hostPub = m.pub; App.hostKey = await net.deriveKey(ident.keys.priv, m.pub); clientHello(); }
  });
  publishPhoto();
  store.set('last', { code, broker: bus.brokerIdx, at: Date.now() });
  await clientHello();
  if (!App.view) go('connecting', { msg: 'Finding you a seat…' });
  clearInterval(App.beat);
  App.beat = setInterval(() => {
    sendHost({ type: 'ping' });
    if (App.view && Date.now() - App.lastViewAt > 13000) { netBanner('Waiting for the host…'); sendHost({ type: 'sync' }); }
  }, 5000);
  // A relay can swallow a message without telling us, so keep knocking until the host lets us in.
  const waiting = () => !App.view && App.mode === 'client' && App.bus === bus;
  let knocks = 0;
  const knock = setInterval(() => {
    if (!waiting() || ++knocks > 20) { clearInterval(knock); return; }
    if (knocks > 2) netBanner('The host is not answering…');
    if (knocks % 4 === 0) bus.renew();
    clientHello();
  }, 2500);
}
async function clientHello() {
  if (!App.bus || !App.ident) return;
  App.bus.publish('up', { t: 'hello', pid: App.me, pub: App.ident.keys.pub });
  await sleep(250);
  await sendHost({ type: 'join', name: App.profile.name, emoji: App.profile.emoji });
}
async function sendHost(obj) {
  if (!App.hostKey || !App.bus) return;
  const sealed = await net.seal(App.hostKey, obj);
  App.bus?.publish('up', { t: 'm', pid: App.me, ...sealed });
}
let dnChain = Promise.resolve();
const onClientDn = (d) => { dnChain = dnChain.then(() => handleDn(d)).catch((e) => console.error(e)); };
async function handleDn(d) {
  if (!d) return;
  if (d.t === 'reject') { toast(String(d.reason), 4000); store.del('last'); teardown(); return; }
  if (d.t === 'who') { clientHello(); return; }
  if (d.t !== 'm') return;
  let msg;
  try { msg = await net.unseal(App.hostKey, d); } catch (_) { return; }
  if (msg.type === 'view') { App.lastViewAt = Date.now(); netBanner(null); applyView(msg.v); } else if (msg.type === 'error') {
    toast(msg.error, 3500); sfx.play('wrong');
    if (msg.fatal) { store.del('last'); teardown(); }
  }
}
function teardown() {
  clearInterval(App.loop); clearInterval(App.beat);
  if (App.bus) App.bus.close();
  Object.assign(App, { mode: null, code: null, me: null, bus: null, game: null, view: null, pubs: {}, keyP: {}, chain: {}, seen: {}, lastSent: {}, ident: null, hostKey: null, endAt: 0, bet: null, ar: null, shots: {}, mem: null, sentItems: false });
  closeSheet(); netBanner(null); go('home');
}
function act(a) {
  if (App.mode === 'host') {
    const res = App.game.handle(App.me, a, Date.now());
    if (!res.ok && res.error && res.error !== '?') { toast(res.error); sfx.play('wrong'); }
    afterChange();
  } else if (App.mode === 'client') sendHost({ type: 'act', a });
}

// ======================================================================
// view + reactions
// ======================================================================
function applyView(v) {
  const prev = App.view;
  App.view = v; App.screen = 'game';
  App.endAt = v.left ? Date.now() + v.left : 0;
  if (!App.sentItems) { App.sentItems = true; if (App.has.join() !== v.has.join()) act({ type: 'items', has: App.has }); }
  if (!prev || prev.no !== v.no || prev.phase !== v.phase || prev.r?.ch !== v.r?.ch) App.bet = v.r?.myBet ?? null;
  if (App.shotOut && v.phase === 'card') { App.shotOut = false; App.bus.publish(`av/${App.me}~p`, null, { retain: true }); }
  if (prev && prev.phase !== v.phase && v.phase !== 'lobby') closeSheet();
  const mine = (w) => w?.r && ((w.r.step === 'turns' && w.r.order[w.r.turn] === App.me) || (w.r.step === 'bid' && w.r.turnId === App.me) || (w.r.step === 'prove' && w.r.by === App.me));
  if (mine(v) && !mine(prev)) { sfx.play('turn'); vibrate([60, 40, 120]); }
  render();
}
function onFx(e) {
  const me = e.by === App.me;
  switch (e.type) {
    case 'join': sfx.play('join'); break;
    case 'start': sfx.play('open'); break;
    case 'card': sfx.play('thunk'); break;
    case 'begin': sfx.play('open'); vibrate(40); break;
    case 'ready': case 'voted': sfx.play('stamp', { vol: me ? 1 : 0.5 }); break;
    case 'in': case 'pressed': if (!me) sfx.play('key'); break;
    case 'found': sfx.play('join', { vol: 1.4 }); if (!me) vibrate(60); break;
    case 'out': sfx.play('wrong'); break;
    case 'check': sfx.play('stamp'); break;
    case 'vote': sfx.play('suspense'); break;
    case 'bid': case 'raise': sfx.play('coins', { vol: 0.8 }); break;
    case 'sold': sfx.play('stamp'); sfx.play('coins', { delay: 0.15 }); if (me) vibrate([60, 40, 100]); break;
    case 'unsold': case 'fold': sfx.play('swing'); break;
    case 'prove': sfx.play('suspense'); break;
    case 'caught': sfx.play('wrong'); vibrate([200, 60, 200]); break;
    case 'timeup': sfx.play('timeup'); vibrate([120, 60, 120]); break;
    case 'result': sfx.play('swing'); sfx.play((e.win || []).includes(App.me) ? 'ngam' : 'stamp', { delay: 0.75 }); if ((e.win || []).includes(App.me)) setTimeout(() => vibrate([60, 40, 160]), 750); break;
    case 'over': sfx.play('win'); sfx.play('cheer', { delay: 1 }); break;
    default: break;
  }
}

// ======================================================================
// RENDER — a screen is mounted once per situation, then only the regions that changed are rewritten
// ======================================================================
const R = { key: null, cache: {} };
function go(name, data = {}) { App.screen = name; App.data = data; R.key = null; render(); }
function mount(key, html, tone = '') {
  document.body.dataset.tone = tone;
  if (R.key === key) return false;
  R.key = key; R.cache = {};
  $('#screen').innerHTML = html;
  return true;
}
function fill(id, html) {
  if (R.cache[id] === html) return;
  R.cache[id] = html;
  const el = $('#' + id);
  if (el) el.innerHTML = html;
}
function render() {
  if (App.screen === 'connecting') { mount('c' + App.data.msg, `<div class="mid"><div class="weigh">${dialHTML()}</div><h2>${esc(App.data.msg)}</h2><button class="btn ghost" data-act="cancel">Cancel</button></div>`); return; }
  if (App.screen !== 'game' || !App.view) { rHome(); return; }
  const v = App.view;
  if (v.r && !v.r.inIt && v.phase !== 'result' && v.phase !== 'card') { rWatch(v); return; }
  ({ lobby: rLobby, card: rCard, play: rPlay, check: rCheck, vote: rVote, last: rLast, result: rResult, over: rOver })[v.phase](v);
}

// ---------- shared pieces ----------
const fmt = (n) => (n < 0 ? '\u2212' : '') + Math.abs(n);
const plus = (n) => (n < 0 ? '\u2212' : '+') + Math.abs(n);
const faces = (l, cls = '') => l.map((id) => avHTML(id, cls)).join('');
const timerHTML = () => (App.endAt ? `<div class="timer" id="tm">${dialHTML('mini')}<b></b></div>` : '');
function barHTML(v, title, sub = '') { return `<div class="grow"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>${timerHTML()}<button class="ib" data-act="menu" aria-label="Menu">${ico('menu')}</button>`; }
const roundOf = (v) => `Round ${v.no} of ${v.total}`;
const shell = (mid = '', extra = '') => `<div class="play ${extra}"><div id="bar" class="bar"></div><div class="scroll ${mid}" id="mid"></div><footer id="foot"></footer></div>`;
const moveOn = (v, t = 'Move on without them') => (v.isHost ? `<button class="btn ghost sm" data-act="skip">${t}</button>` : '');
// who is finished, who are we waiting for
const doneRow = (v, l) => `<div class="inn">${v.r.in.map((id) => `<span class="${l.includes(id) ? 'in' : ''}">${avHTML(id)}</span>`).join('')}</div>`;
const waiting = (v, l) => { const w = v.r.in.filter((id) => !l.includes(id)); return !w.length ? '' : w.length > 2 ? `Waiting for ${w.length} players` : `Waiting for ${w.map(nameOf).map(esc).join(' and ')}`; };
function scoresHTML(v) { return `<div class="scores">${v.players.slice().sort((a, b) => b.score - a.score).map((p) => `<div class="sc ${p.id === App.me ? 'mine' : ''} ${p.online ? '' : 'off'}">${avHTML(p.id)}<b>${fmt(p.score)}</b><small>${esc(nameOf(p.id))}</small></div>`).join('')}</div>`; }
const tags = (c) => (c.items ? c.items.map((k) => `<i class="tag need">${ITEMS[k]}</i>`).join('') : '<i class="tag">Nothing needed</i>');

// ---------- home ----------
function rHome() {
  const pr = App.profile, code = App.data.code || '', saved = store.get('host'), last = store.get('last');
  const canResume = saved && Date.now() - saved.savedAt < 6 * 3600e3 && saved.state && saved.state.phase !== 'lobby';
  const canRejoin = last && !last.host && Date.now() - last.at < 6 * 3600e3 && store.get('id_' + last.code);
  mount('home' + code, `<div class="home">
    <button class="hero" data-act="swing" aria-label="NGAM!">${dialHTML('sway')}<span class="pan"><b>NGAM!</b></span><i class="beta">BETA</i></button>
    <p class="lead1">${CHALLENGES.length} small challenges. Closest wins.</p>
    ${canResume ? `<button class="btn primary block" data-act="resumeHost">Resume room ${esc(saved.code)}</button>` : ''}
    ${canRejoin && !code ? `<button class="btn primary block" data-act="rejoin">Rejoin room ${esc(last.code)}</button>` : ''}
    <section class="you"><button class="me" data-act="pickGallery" id="meav" aria-label="Choose a photo"></button>
      <div class="grow"><label class="lab" for="nameIn">Your name</label><input id="nameIn" maxlength="16" value="${esc(pr.name)}" autocomplete="off" placeholder="Write it here">
      <div class="row wrap"><button class="btn sm" data-act="pickCamera">${ico('camera')}Selfie</button><button class="btn sm" data-act="pickGallery">${ico('image')}Gallery</button><span id="rm"></span></div></div></section>
    ${code ? `<section class="join"><label class="lab" for="codeIn">Room code</label><input id="codeIn" class="code" maxlength="5" value="${esc(code)}" autocomplete="off" spellcheck="false"><button class="btn primary block big" data-act="doJoin">Join this room</button></section><button class="btn ghost block" data-act="hostInstead">Open a new room instead</button>`
    : `<button class="btn primary block big" data-act="doCreate">Open a room</button><section class="join"><label class="lab" for="codeIn">Or join one</label><div class="row"><input id="codeIn" class="code" maxlength="5" placeholder="CODE" autocomplete="off" spellcheck="false"><button class="btn" data-act="doJoin">Join</button></div></section>`}
    <div class="row center"><button class="btn ghost sm" data-act="rules">${ico('book')}How it works</button><button class="btn ghost sm" data-act="list">${ico('list')}Challenges</button><button class="btn ghost sm" data-act="testSound">${ico('sound')}Test sound</button></div>
    <p class="made">Made by mnm</p></div>`);
  fill('meav', pr.photo ? `<i class="av xl" style="background-image:url('${pr.photo}')"></i>` : `<button class="av xl" data-act="nextColor" style="background-color:${avColor(pr.emoji)}" aria-label="Change colour">${esc((pr.name.trim()[0] || '?').toUpperCase())}</button>`.replace(/button/g, 'i'));
  fill('rm', pr.photo ? '<button class="btn sm ghost" data-act="clearPhoto">Remove</button>' : `<button class="btn sm" data-act="nextColor"><i class="dot" style="background:${avColor(pr.emoji)}"></i>Colour</button>`);
}

// ---------- lobby ----------
function rLobby(v) {
  const host = v.isHost, s = v.settings;
  if (mount('lobby', `<div class="play"><header id="top" class="bar"></header><div class="scroll gap">
      <section class="codebox"><div class="cb"><small>Room code</small><b>${esc(v.code)}</b><span>${esc((location.host + location.pathname).replace(/index\.html$/, ''))}</span></div><div class="qr" id="qr"></div>
      <div class="row"><button class="btn sm" data-act="share">${ico('share')}Share link</button><button class="btn sm ghost" data-act="copy">${ico('copy')}Copy</button></div></section>
      <div id="people"></div><section class="sheetp" id="things"></section><section class="sheetp" id="sets"></section></div><footer id="foot"></footer></div>`)) drawQR();
  fill('top', `<div class="grow"><b>NGAM!</b><small>${v.players.length} of ${MAX_PLAYERS} players</small></div><button class="ib" data-act="mute" aria-label="Sound">${ico(sfx.muted ? 'mute' : 'sound')}</button><button class="ib" data-act="menu" aria-label="Menu">${ico('menu')}</button>`);
  fill('people', `<div class="list">${v.players.map((p) => `<div class="who ${p.online ? '' : 'off'}">${avHTML(p.id)}<b>${esc(nameOf(p.id))}${p.id === v.host ? '<small>Host</small>' : ''}</b>${host && p.id !== App.me ? `<button class="x" data-act="kick" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">${ico('cross')}</button>` : ''}</div>`).join('')}</div>${DEV && host ? '<button class="btn sm ghost" data-act="addBot">Add bot</button>' : ''}`);
  fill('things', `<div class="set"><b>What do you have right now?</b><small>${s.place === 'far' ? 'Far apart, so a challenge only comes up when everyone has the thing.' : 'One of each is enough for the whole room. Tick what is within reach.'}</small><div class="ticks">${Object.keys(ITEMS).map((k) => `<button class="tk ${App.has.includes(k) ? 'on' : ''} ${v.items.includes(k) ? 'room' : ''}" data-act="has" data-k="${k}" aria-pressed="${App.has.includes(k)}"><i>${App.has.includes(k) ? ico('tick') : ''}</i>${ITEMS[k]}${v.items.includes(k) && !App.has.includes(k) ? '<small>someone has it</small>' : ''}</button>`).join('')}</div></div>`);
  const chips = (k, opts) => `<div class="chips">${opts.map(([val, t]) => `<button class="chip ${s[k] === val ? 'on' : ''}" ${host ? `data-act="set" data-k="${k}" data-v="${val}"` : 'disabled'}>${t}</button>`).join('')}</div>`;
  const line = (t, h, note = '') => `<div class="set"><b>${t}</b>${h}${note ? `<small>${note}</small>` : ''}</div>`;
  fill('sets', [
    line('Challenges', `<button class="btn sm" data-act="list">${ico('list')}${v.count} ready</button>`),
    `<div class="chips packs">${Object.keys(PACKS).map((k) => `<button class="chip ${s.packs.includes(k) ? 'on' : ''}" ${host ? `data-act="pack" data-k="${k}"` : 'disabled'}>${PACKS[k]}</button>`).join('')}</div>`,
    line('Rounds', chips('rounds', ROUNDS.map((x) => [x, x]))),
    line('We are', chips('place', [['room', 'In one room'], ['far', 'Far apart']]), s.place === 'far' ? 'Call each other first. Finding things needs a photo.' : 'You check each other with your own eyes.'),
    line('Bets', chips('bets', [[true, 'On'], [false, 'Off']]), 'Before each challenge: how close will you be, or who will win? Points only, no money.'),
    line('Last place has to', host ? `<button class="btn sm" data-act="forfeitSheet">${s.forfeit ? 'Change' : 'Choose'}</button>` : '', esc(s.forfeit || 'Nothing. Lucky them.')),
  ].join(''));
  fill('foot', host ? `<button class="btn primary block big" data-act="start" ${v.blocker ? 'disabled' : ''}>Start</button>${v.blocker ? `<small>${esc(v.blocker)}</small>` : ''}` : '<p class="wait">Waiting for the host to start</p>');
}

// ---------- the challenge card, with the bet ----------
const betLine = (c, i) => (c.kind === 'reflex' ? `Under ${c.bet[i]} ms` : c.kind === 'number' ? `${c.bet[i]} tries or fewer` : c.bet[i] === 0 ? 'Dead on' : c.kind === 'colour' ? ['Roughly it', 'Very close', 'Nearly the same'][i] : c.kind === 'half' ? `${50 - c.bet[i]} / ${50 + c.bet[i]} or better` : c.better === 'low' ? `${c.bet[i]} ${c.unit} or less` : `Within ${c.unit === 's' ? c.bet[i].toFixed(2) : c.bet[i]}${c.unit === '°' || c.unit === '%' ? '' : ' '}${c.unit}`);
function rCard(v) {
  const r = v.r, c = byId(r.ch), set = r.ready.includes(App.me);
  mount('card' + v.no + r.ch, shell('cardw'), 'card');
  fill('bar', barHTML(v, roundOf(v), PACKS[c.pack]));
  const o = (val, t, n) => `<button class="bet ${App.bet === val ? 'on' : ''}" data-act="bet" data-v="${esc(val)}" ${set || !r.inIt ? 'disabled' : ''}><span>${t}</span>${n}</button>`;
  fill('mid', `<article class="tagc"><h1>${esc(c.name)}</h1>${c.goal ? `<p class="goal">${esc(c.goal(r.p))}</p>` : ''}<p class="how">${esc(c.how)}</p><p class="tip">${esc(c.tip)}</p><div class="tags">${tags(c)}${c.time ? `<i class="tag">${c.time < 120 ? c.time + ' seconds' : c.time / 60 + ' minutes'}</i>` : ''}</div></article>
    ${!r.inIt ? '<p class="wait">You join in the next round.</p>' : r.bk ? `<section class="bets"><h2>${r.bk === 'near' ? 'How close will you be?' : 'Who wins this?'}</h2>${r.bk === 'near' ? `<div class="btl">${[0, 1, 2].map((i) => o(i, betLine(c, i), `<em>+${BET_PTS[i]}</em>`)).join('')}</div><p class="note">Miss it and you lose 1 point. No bet, no risk.</p>` : `<div class="btw">${r.in.map((id) => o(id, `${avHTML(id)}${esc(nameOf(id))}`, '')).join('')}</div><p class="note">Right gives you 1 point. Wrong costs nothing.</p>`}</section>` : ''}`);
  fill('foot', `${set || !r.inIt ? `${doneRow(v, r.ready)}<small>${waiting(v, r.ready)}</small>` : `<button class="btn primary block big" data-act="ready">${App.bet != null ? 'Bet and ready' : r.bk ? 'Ready, no bet' : 'Ready'}</button>`}${v.isHost ? `<div class="row center"><button class="btn ghost sm" data-act="swapSheet">${ico('shuffle')}Another challenge</button><button class="btn ghost sm" data-act="go">Start now</button></div>` : ''}`);
}

// ---------- playing ----------
const NEED = { stop: 1, blind: 1, hold: 1, reflex: 1, angle: 1, half: 1, dots: 1, number: 1, colour: 1, taps: 1, pour: 1, report: 1 };
function rPlay(v) {
  const c = byId(v.r.ch);
  if (NEED[c.kind]) rSolo(v, c); else ({ find: rFind, bring: rFind, last: rLastIn, word: rTalk, buzzer: rTurns, plate: rPlate, name: rBid, bidstop: rBid })[c.kind](v, c);
}
function mountArena(key, v) { if (mount(key, `<div class="play"><div id="bar" class="bar"></div><div class="arena" id="arena"></div><footer id="foot"></footer></div>`, 'play')) App.ar = arena($('#arena'), v, { act }); else App.ar?.update(v); }
function lockedHTML(v, c) { const m = v.r.mine; return `<div class="locked"><small>${m.early || m.v == null ? 'That was your go' : 'You got'}</small>${c.kind === 'colour' && Array.isArray(m.v) ? `<div class="pair"><i style="background:hsl(${v.r.p.target[0]} ${v.r.p.target[1]}% ${v.r.p.target[2]}%)"></i><i style="background:hsl(${m.v[0]} ${m.v[1]}% ${m.v[2]}%)"></i></div><p>The real one, and yours.</p>` : `<b>${esc(valueText(c, m, v.r.p))}</b>`}${c.goal && !c.secret && !['reflex', 'half', 'colour', 'pour'].includes(c.kind) ? `<p>Target ${esc(c.goal(v.r.p))}</p>` : ''}</div>`; }
function rSolo(v, c) {
  if (v.r.mine) {
    mount('lock' + v.no, shell('center2'), 'play'); fill('bar', barHTML(v, esc(c.name), roundOf(v))); fill('mid', lockedHTML(v, c));
    fill('foot', `${doneRow(v, v.r.done)}<small>${waiting(v, v.r.done)}</small>${moveOn(v)}`); return;
  }
  mountArena('solo' + v.no + v.r.ch, v);
  fill('bar', barHTML(v, esc(c.name), v.r.step === 'enter' ? 'Time is up. Measure and type it in.' : roundOf(v)));
  fill('foot', c.kind === 'report' ? doneRow(v, v.r.done) + moveOn(v) : '');
}
const far = () => App.view.settings.place === 'far';
function foundIt() { act({ type: 'found', ms: Math.round(performance.now() - App.t0) }); }
function rFind(v, c) {
  const r = v.r, got = r.done.includes(App.me), drawn = r.p.draw;
  if (mount('find' + v.no, shell('center2'), got ? 'play' : 'hunt')) App.t0 = performance.now();
  document.body.dataset.tone = got ? 'play' : 'hunt';
  fill('bar', barHTML(v, esc(c.name), roundOf(v)));
  fill('mid', `<p class="small">${drawn ? 'Draw, with your eyes closed' : c.kind === 'bring' ? 'Fetch' : 'Find'}</p><h1 class="huge">${esc(r.p.what)}</h1>${got ? `<p class="big">${c.kind === 'bring' ? 'Hold on to it. You defend it in one sentence.' : 'Keep it with you. You have to show it.'}</p>` : ''}<ol class="log">${r.done.slice().sort((a, b) => r.res[a].v - r.res[b].v).map((id) => `<li>${avHTML(id)}<b>${esc(nameOf(id))}</b><em>${(r.res[id].v / 1000).toFixed(1)} s</em></li>`).join('')}</ol>`);
  fill('foot', got ? `<small>${waiting(v, r.done)}</small>${moveOn(v, 'Stop here')}` : `<button class="press flat" data-act="found"><span>${far() ? ico('camera') + 'Snap it' : drawn ? 'Done' : c.kind === 'bring' ? 'Got it' : 'Found it'}</span></button>`);
}
function rLastIn(v, c) {
  const r = v.r, out = r.done.includes(App.me);
  if (mount('last' + v.no, `<div class="play"><div id="bar" class="bar"></div><div class="arena" id="arena"></div><div id="mid"></div><footer id="foot"></footer></div>`, 'play')) { const el = $('#arena'); el.innerHTML = '<h1 class="huge">Get ready</h1>'; setTimeout(() => { if ($('#arena') === el) { el.innerHTML = '<h1 class="huge">Go!</h1><p class="big">Last one in wins.</p>'; sfx.play('go'); } }, 3000); }
  fill('bar', barHTML(v, esc(c.name), `${r.in.length - r.done.length} still in`));
  fill('mid', `<div class="inn big">${r.in.map((id) => `<span class="${r.done.includes(id) ? '' : 'in'}">${avHTML(id, 'l')}<small>${esc(nameOf(id))}</small></span>`).join('')}</div>`);
  fill('foot', out ? `<p class="wait">You are out. Watch the others closely.</p>${moveOn(v, 'Stop here')}` : `<button class="press flat red" data-act="out"><span>${esc(c.out)}</span></button>`);
}
// Kata Penyamar: the word stays covered until you hold it
const roleHTML = (r, time) => `<button class="secret" data-peek><span class="cover">Hold to look<small>Nobody else should see this</small></span><span class="inside">${r.isImp ? `<b>Imposter</b><small>${time ? 'You do not get the time. Copy the others.' : `You do not get the word. It is one of: ${esc(r.cat)}.`}</small>` : `<b>${time ? Number(r.word).toFixed(2) + ' s' : esc(r.word)}</b><small>${time ? 'Everyone has this time, except the imposter.' : `${esc(r.cat)}. Everyone has it, except the imposter.`}</small>`}</span></button>`;
function rTalk(v, c) {
  const r = v.r, ok = r.ready2.includes(App.me);
  mount('talk' + v.no, shell('gap'), 'card');
  fill('bar', barHTML(v, esc(c.name), `${r.imps} imposter${r.imps > 1 ? 's' : ''} among you`));
  fill('mid', `${roleHTML(r)}<h3>One clue each, in this order. Go around twice.</h3><ol class="log">${r.order.filter(P).map((id, i) => `<li><strong>${i + 1}</strong>${avHTML(id)}<b>${esc(nameOf(id))}</b></li>`).join('')}</ol>`);
  fill('foot', `${ok ? `${doneRow(v, r.ready2)}<small>${waiting(v, r.ready2)}</small>` : '<button class="btn primary block big" data-act="ready2">Everyone spoke. Vote.</button>'}${moveOn(v, 'Vote now')}`);
}
function rTurns(v, c) {
  const r = v.r, who = r.order[r.turn], me = who === App.me;
  if (me) {
    if (mount('myturn' + v.no, `<div class="play"><div id="bar" class="bar"></div><div class="arena" id="arena"></div><footer id="foot"></footer></div>`, 'play')) $('#arena').innerHTML = `${roleHTML(r, true)}<p class="big">The clock is hidden. Everybody will see your time.</p><button class="btn primary big block" data-act="myclock">Start my clock</button>`;
    fill('bar', barHTML(v, 'Your turn', esc(c.name))); return;
  }
  mount('turns' + v.no, shell('gap'), 'card');
  fill('bar', barHTML(v, `${esc(nameOf(who))} is on`, esc(c.name)));
  fill('mid', `${roleHTML(r, true)}${timesHTML(r)}`); fill('foot', moveOn(v, 'Skip this player'));
}
const timesHTML = (r) => `<ol class="log">${r.order.filter(P).map((id, i) => `<li class="${i === r.turn ? 'on' : ''}"><strong>${i + 1}</strong>${avHTML(id)}<b>${esc(nameOf(id))}</b><em>${r.res[id] ? (r.res[id].v == null ? 'none' : r.res[id].v.toFixed(2)) : ''}</em></li>`).join('')}</ol>`;

// ---------- Pinggan RM20 ----------
const plateHTML = (l) => `<div class="plate">${l.length ? l.map(([t, n]) => `<span>${esc(t)}<em>${n}</em></span>`).join('') : '<small>Empty plate</small>'}</div>`;
function rPlate(v, c) {
  const r = v.r, mine = r.by === App.me, money = r.money[App.me], full = r.plates[App.me].length >= PLATE_MAX, can = r.step === 'lot' && !mine && !full;
  mount('plate' + v.no, shell('gap'), 'play');
  fill('bar', barHTML(v, esc(r.theme), `Item ${Math.min(r.i + 1, r.n)} of ${r.n}`));
  fill('mid', `<div class="lot ${r.step === 'sold' ? 'sold' : ''}"><h1>${esc(r.lot || '')}</h1><p>${r.step === 'sold' ? (r.by ? `Sold to <b>${esc(nameOf(r.by))}</b> for RM${r.price}` : 'Nobody wanted it') : r.by ? `RM${r.price} from <b>${esc(nameOf(r.by))}</b>` : 'No bids yet'}</p></div>
    <h3>Your plate, RM${money} left</h3>${plateHTML(r.plates[App.me])}<div class="others">${r.in.filter((id) => id !== App.me).map((id) => `<div>${avHTML(id)}<b>${esc(nameOf(id))}</b><small>RM${r.money[id]}, ${r.plates[id].length} of ${PLATE_MAX}</small></div>`).join('')}</div>`);
  fill('foot', full ? '<p class="wait">Your plate is full. Enjoy the show.</p>' : `<div class="row bidrow">${[1, 2, 5].map((n) => `<button class="btn ${n === 1 ? 'primary' : ''} big grow" data-act="bid" data-n="${r.price + n}" ${can && r.price + n <= money ? '' : 'disabled'}>RM${r.price + n}</button>`).join('')}</div>${mine && r.step === 'lot' ? '<small>You are winning this one.</small>' : ''}`);
}

// ---------- bida ----------
function rBid(v, c) {
  const r = v.r, name = c.kind === 'name', me = r.turnId === App.me, st = STEPS[c.kind], say = (i) => (name ? String(st[i]) : st[i].toFixed(2) + ' s');
  const head = `<p class="small">${name ? 'Name as many as you can' : 'Stop the clock at'}</p><h1 class="huge">${name ? esc(r.p.topic) : r.p.target.toFixed(2) + ' s'}</h1>`;
  if (r.step === 'prove' && r.by === App.me && !name) { if (mount('prove' + v.no, `<div class="play"><div id="bar" class="bar"></div><div class="arena" id="arena"></div><footer id="foot"></footer></div>`, 'play')) App.ar = arena($('#arena'), v, { act }); fill('bar', barHTML(v, 'Prove it', `You promised within ${say(r.cur)}`)); return; }
  mount('bid' + v.no + r.step, shell('center2'), r.step === 'bid' ? 'card' : 'play');
  fill('bar', barHTML(v, esc(c.name), r.step === 'bid' ? `${r.alive.length} still bidding` : r.step === 'prove' ? 'Prove it' : 'Did they do it?'));
  if (r.step === 'bid') {
    fill('mid', `${head}<div class="promise"><small>${r.by ? `${esc(nameOf(r.by))} promised` : 'No promise yet'}</small><b>${r.cur >= 0 ? (name ? say(r.cur) : 'within ' + say(r.cur)) : '?'}</b></div><div class="inn big">${r.in.map((id) => `<span class="${r.alive.includes(id) ? 'in' : ''} ${id === r.turnId ? 'turn' : ''}">${avHTML(id, 'l')}<small>${esc(nameOf(id))}</small></span>`).join('')}</div>`);
    const first = r.cur < 0, base = first ? (name ? 2 : 0) : r.cur + 1, opts = [...new Set(name ? [base, base + 1, base + 2, base + 4] : [base, base + 1, base + 2, base + 3])].filter((i) => i < st.length);
    fill('foot', me ? `<div class="row bidrow">${opts.map((i, k) => `<button class="btn ${k ? '' : 'primary'} big grow" data-act="raise" data-i="${i}">${say(i)}</button>`).join('')}</div><button class="btn block" data-act="drop">${first ? 'Not me' : 'Prove it. I drop out.'}</button>` : `<p class="wait">${r.alive.includes(App.me) ? `${esc(nameOf(r.turnId))} is thinking` : 'You dropped out'}</p>${moveOn(v, 'Skip this player')}`);
  } else if (r.step === 'prove') {
    const you = r.by === App.me;
    fill('mid', `<div class="face">${avHTML(r.by, 'xl')}</div>${head}<div class="promise"><small>${you ? 'You' : esc(nameOf(r.by))} promised</small><b>${name ? say(r.cur) : 'within ' + say(r.cur)}</b></div>${name && !you ? '<button class="tally" data-act="tally"><b id="tally">0</b><small>Tap to count along</small></button>' : ''}`);
    fill('foot', name ? (you ? '<button class="btn primary block big" data-act="proved">Done</button>' : '<small>They have 30 seconds. Keep count.</small>') : '<p class="wait">They are at the clock. Quiet, or not.</p>');
  } else {
    fill('mid', `<div class="face">${avHTML(r.by, 'xl')}</div>${head}<h2>${r.by === App.me ? 'The others decide' : `Did ${esc(nameOf(r.by))} name ${say(r.cur)}?`}</h2>`);
    fill('foot', r.by === App.me || r.judged.includes(App.me) ? `<small>Waiting for the verdict</small>${moveOn(v, 'Decide now')}` : '<div class="row"><button class="btn big grow" data-act="judge" data-v="0">No</button><button class="btn primary big grow" data-act="judge" data-v="1">Yes, done</button></div>');
  }
}

// ---------- check, vote, last chance ----------
const shotHTML = (id) => { const s = shotOf(id); return s ? `<img class="shot" src="${s}" alt="Photo from ${esc(nameOf(id))}">` : ''; };
function rCheck(v) {
  const r = v.r, c = byId(r.ch), ok = r.fair.includes(App.me), l = r.in.filter((id) => (c.kind === 'last' ? true : r.res[id]?.v != null)).sort((a, b) => (r.res[a]?.v ?? 1e9) - (r.res[b]?.v ?? 1e9));
  if (c.kind === 'last') l.reverse();
  mount('check' + v.no, shell('gap'), 'card'); fill('bar', barHTML(v, 'Show it', esc(c.name)));
  fill('mid', `<h2>${c.kind === 'find' ? `Show everyone: ${esc(r.p.what)}` : 'Is all of this true?'}</h2><p>Object to anything you do not believe. More than half of the others cancels it.</p><ol class="log">${l.map((id) => { const o = r.obj[id] || [], me = o.includes(App.me); return `<li class="tall">${shotHTML(id)}${avHTML(id)}<b>${esc(nameOf(id))}<small>${esc(valueText(c, r.res[id], r.p))}${o.length ? `, ${o.length} object${o.length > 1 ? '' : 's'}` : ''}</small></b>${id !== App.me && r.inIt && r.res[id] ? `<button class="btn sm ${me ? 'red' : ''}" data-act="obj" data-id="${esc(id)}">${me ? 'Objected' : 'Object'}</button>` : ''}</li>`; }).join('')}</ol>`);
  fill('foot', `${ok ? `<small>${waiting(v, r.fair)}</small>` : '<button class="btn primary block big" data-act="fair">Done checking</button>'}${moveOn(v)}`);
}
function rVote(v) {
  const r = v.r, c = byId(r.ch), voted = r.voted.includes(App.me), imp = c.kind === 'word' || c.kind === 'buzzer', l = r.in.filter((id) => (r.plates ? r.plates[id].length : imp || r.res[id]));
  mount('vote' + v.no, shell('gap'), 'card'); fill('bar', barHTML(v, imp ? 'Who is the imposter?' : 'Vote for the best', esc(c.name)));
  fill('mid', `<p>${imp ? 'Talk first. Then point your finger.' : c.kind === 'plate' ? 'Defend your plate, then vote for another one.' : 'One sentence each to defend it. Then vote.'}</p><div class="votes">${l.map((id) => `<button class="votec ${App.voteFor === v.no + id && voted ? 'on' : ''}" data-act="vote" data-id="${esc(id)}" ${voted || id === App.me ? 'disabled' : ''}><span class="row">${avHTML(id, 'l')}<b>${esc(nameOf(id))}</b>${c.kind === 'buzzer' ? `<em>${r.res[id]?.v != null ? r.res[id].v.toFixed(2) + ' s' : 'none'}</em>` : ''}</span>${r.plates ? plateHTML(r.plates[id]) : shotHTML(id)}</button>`).join('')}</div>`);
  fill('foot', voted ? `${doneRow(v, r.voted)}<small>${waiting(v, r.voted)}</small>${moveOn(v)}` : '<small>Tap one. You cannot change it.</small>');
}
function rLast(v) {
  const r = v.r, me = r.caught === App.me, time = byId(r.ch).kind === 'buzzer';
  mount('lastc' + v.no, shell('center2'), 'hunt'); fill('bar', barHTML(v, 'Caught!', esc(byId(r.ch).name)));
  fill('mid', `<div class="face">${avHTML(r.caught, 'xl')}</div><h1 class="huge">${me ? 'You were caught' : `${esc(nameOf(r.caught))} is the imposter`}</h1><p class="big">${me ? `Save one point: what was the ${time ? 'time' : 'word'}?` : `One last chance: they can still guess the ${time ? 'time' : 'word'}.`}</p>${me ? `<div class="opts">${r.opts.map((w) => `<button class="btn big" data-act="pick" data-w="${esc(w)}">${time ? w.toFixed(2) + ' s' : esc(w)}</button>`).join('')}</div>` : ''}`);
  fill('foot', moveOn(v));
}
function rWatch(v) { const c = byId(v.r.ch); mount('watch' + v.no, shell('center2'), 'card'); fill('bar', barHTML(v, esc(c.name), roundOf(v))); fill('mid', '<h1 class="huge">You are next</h1><p class="big">They are in the middle of a round. You join in the next one.</p>'); fill('foot', ''); }

// ---------- result: everyone's needle on one ruler, the middle is NGAM ----------
function rulerHTML(r, c) {
  const l = r.rank.filter((x) => typeof x.v === 'number' && x.err != null), t = r.p.target;
  if (!l.length || typeof t !== 'number' || c.better || c.kind === 'half') return '';
  const m = Math.max(...l.map((x) => Math.abs(x.v - t)), (c.bet?.[1] || 1)) * 1.12;
  const dec = c.unit === 's' ? 2 : m < 5 ? 1 : 0;
  return `<div class="ruler"><div class="rl"><i class="mid0"></i>${l.map((x, i) => `<span style="left:${50 + ((x.v - t) / m) * 46}%;--i:${i}" class="${x.place === 1 ? 'win' : ''}">${avHTML(x.id)}</span>`).join('')}</div><div class="rt"><small>${(t - m > 0 ? t - m : 0).toFixed(dec)}</small><b>${esc(c.goal && !c.secret && c.kind !== 'pour' ? c.goal(r.p) : t + (c.unit === '%' ? '%' : ''))}</b><small>${(t + m).toFixed(dec)}</small></div></div>`;
}
const WHY = { bet: 'bet', vote: 'right vote', escape: 'escaped', word: 'guessed it', bida: 'bida' };
function rResult(v) {
  const r = v.r, c = byId(r.ch), g = (id) => (r.gain[id] || []).reduce((n, x) => n + x[0], 0);
  mount('result' + v.no, `<div class="play"><div id="bar" class="bar"></div><div class="scroll gap" id="mid"></div><div id="scores"></div><footer id="foot"></footer></div>`, 'win');
  fill('bar', barHTML(v, esc(c.name), roundOf(v)));
  let h;
  if (r.rank) {
    const w = r.rank.filter((x) => x.place === 1);
    h = `<div class="headr">${w.length ? `<div class="face">${faces(w.map((x) => x.id), 'xl')}</div>` : ''}<h1 class="huge">${!w.length ? 'Nobody made it' : w.length > 2 ? 'A tie!' : w.length === 1 && w[0].id === App.me ? 'You win it' : w.map((x) => esc(nameOf(x.id))).join(' and ')}</h1>${c.kind === 'number' ? `<p class="big">It was ${r.p.target}</p>` : c.kind === 'dots' ? `<p class="big">There were ${r.p.target} limes</p>` : ''}</div>${rulerHTML(r, c)}
      <ol class="log rank">${r.rank.map((x) => `<li class="${x.place === 1 ? 'ok' : ''}"><strong>${x.place || '\u2013'}</strong>${avHTML(x.id)}<b>${esc(nameOf(x.id))}<small>${c.kind === 'colour' && x.v ? `<i class="chipc" style="background:hsl(${r.p.target[0]} ${r.p.target[1]}% ${r.p.target[2]}%)"></i><i class="chipc" style="background:hsl(${x.v[0]} ${x.v[1]}% ${x.v[2]}%)"></i>` : ''}${esc(valueText(c, c.kind === 'last' && x.v == null ? null : x, r.p))}${x.bet != null ? ` <i class="tag ${x.hit ? 'good' : 'bad'}">${r.bk === 'near' ? `Bet ${esc(betLine(c, x.bet).toLowerCase())}` : `Bet on ${esc(x.bet === App.me ? 'you' : nameOf(x.bet))}`}: ${x.hit ? 'yes' : 'no'}</i>` : ''}</small></b><em>${g(x.id) ? plus(g(x.id)) : '0'}</em></li>`).join('')}</ol>`;
  } else if (r.imp) {
    const time = c.kind === 'buzzer';
    h = `<div class="headr"><div class="face">${faces(r.imp.filter(P), 'xl')}</div><h1 class="huge">${r.caught ? 'Caught' : 'Got away'}</h1><p class="big">${r.imp.map(nameOf).map(esc).join(' and ')} ${r.imp.length > 1 || r.imp[0] === App.me ? 'were' : 'was'} the imposter${r.imp.length > 1 ? 's' : ''}. The ${time ? 'time' : 'word'} was <b>${time ? r.word.toFixed(2) + ' s' : esc(r.word)}</b>.${r.guess != null ? ` The last guess was ${time ? r.guess.toFixed(2) + ' s' : esc(r.guess)}.` : ''}</p></div>
      <ol class="log">${r.in.map((id) => `<li>${avHTML(id)}<b>${esc(nameOf(id))}<small>${r.votes[id] ? `voted for ${esc(r.votes[id] === App.me ? 'you' : nameOf(r.votes[id]))}` : 'did not vote'}${(r.gain[id] || []).map((x) => ', ' + WHY[x[1]]).join('')}</small></b><em>${g(id) ? plus(g(id)) : '0'}</em></li>`).join('')}</ol>`;
  } else {
    const say = c.kind === 'name' ? `${STEPS.name[Math.max(0, r.cur)]} ${esc(r.p.topic)}` : `within ${STEPS.bidstop[Math.max(0, r.cur)].toFixed(2)} s of ${r.p.target.toFixed(2)}`, x = r.res?.[r.by];
    h = `<div class="headr"><div class="face">${r.by && P(r.by) ? avHTML(r.by, 'xl') : ''}</div><h1 class="huge">${r.won == null ? 'Called off' : r.won ? 'Did it!' : 'Did not make it'}</h1><p class="big">${r.by ? `${esc(nameOf(r.by))} promised ${say}.` : ''}${x?.v != null ? ` Stopped at <b>${x.v.toFixed(2)}</b>.` : ''}</p></div><ol class="log">${r.in.map((id) => `<li>${avHTML(id)}<b>${esc(nameOf(id))}</b><em>${g(id) ? plus(g(id)) : '0'}</em></li>`).join('')}</ol>`;
  }
  fill('mid', h); fill('scores', scoresHTML(v));
  fill('foot', v.isHost ? `<button class="btn primary block big" data-act="next">${v.no >= v.total ? 'Final scores' : 'Next challenge'}</button>` : '<p class="wait">Waiting for the host</p>');
}

// ---------- the end ----------
function rOver(v) {
  const l = v.players.slice().sort((a, b) => b.score - a.score), top = l.filter((p) => p.score === l[0].score), low = l.filter((p) => p.score === l.at(-1).score && p.score < l[0].score), st = v.st || {};
  const best = (f, min) => { const x = l.map((p) => [p.id, f(st[p.id] || {})]).filter(([, n]) => n != null && n > min).sort((a, b) => b[1] - a[1])[0]; return x || null; };
  const near = best((x) => (x.near == null ? null : 1 - x.near), -1e9), bet = best((x) => x.bet, 0), wins = best((x) => x.wins, 0), aw = [near && [near[0], 'Paling ngam', 'came closest to a target'], bet && [bet[0], 'Best gambler', `${plus(bet[1])} from bets`], wins && [wins[0], 'Most wins', `won ${wins[1]} challenge${wins[1] > 1 ? 's' : ''}`]].filter(Boolean);
  mount('over', shell('gap'), 'win'); fill('bar', barHTML(v, 'Final scores'));
  fill('mid', `<div class="headr"><div class="weigh">${dialHTML('sway')}</div><div class="face">${faces(top.map((p) => p.id), 'xl')}</div><h1 class="huge">${top.length === 1 && top[0].id === App.me ? 'You win!' : `${top.map((p) => esc(nameOf(p.id))).join(' and ')} win${top.length > 1 ? '' : 's'}!`}</h1></div>
    <ol class="log rank">${l.map((p, i) => `<li class="${p.score === l[0].score ? 'ok' : ''}"><strong>${l.findIndex((x) => x.score === p.score) + 1}</strong>${avHTML(p.id)}<b>${esc(nameOf(p.id))}</b><em>${fmt(p.score)}</em></li>`).join('')}</ol>
    ${low.length && v.settings.forfeit ? `<div class="forfeit"><small>${low.map((p) => esc(nameOf(p.id))).join(' and ')} now ${low.length > 1 || low[0].id === App.me ? 'have' : 'has'} to</small><b>${esc(v.settings.forfeit)}</b></div>` : ''}
    ${aw.length ? `<div class="awards">${aw.map(([id, t, s]) => `<div>${avHTML(id, 'l')}<span><b>${t}</b><small>${esc(nameOf(id))} ${s}</small></span></div>`).join('')}</div>` : ''}`);
  fill('foot', v.isHost ? `<button class="btn primary block big" data-act="start" ${v.blocker ? 'disabled' : ''}>Play again</button><button class="btn ghost block" data-act="toLobby">Back to the room</button>` : '<p class="wait">Waiting for the host</p>');
}

// ======================================================================
// sheets
// ======================================================================
function sheet(html) { const m = $('#modal'), y = $('.sheet')?.scrollTop || 0, was = m.classList.contains('on'); m.innerHTML = `<div class="sheet" role="dialog">${html}</div>`; m.classList.add('on'); if (was) { $('.sheet').style.animation = 'none'; $('.sheet').scrollTop = y; } }
function closeSheet() { App.confirm = null; App.sheet = null; const m = $('#modal'); m.classList.remove('on'); m.innerHTML = ''; }
function ask(title, text, yes, fn) { sheet(`<h2>${title}</h2><p>${text}</p><button class="btn red block" data-act="yes">${yes}</button><button class="btn block" data-act="close">Cancel</button>`); App.confirm = fn; }
function menuSheet() {
  const v = App.view, on = v && !['lobby', 'over'].includes(v.phase);
  sheet(`<h2>Room ${esc(App.code)}</h2>${v ? scoresHTML(v) : ''}<div class="stack"><button class="btn block" data-act="showCode">${ico('share')}Show the code</button><button class="btn block" data-act="rules">${ico('book')}How it works</button><button class="btn block" data-act="mute">${ico(sfx.muted ? 'mute' : 'sound')}${sfx.muted ? 'Sound is off' : 'Sound is on'}</button><button class="btn block" data-act="testSound">Test sound</button>${v?.isHost && on ? '<button class="btn block" data-act="endGame">End the game now</button>' : ''}${v?.isHost ? '<button class="btn red block" data-act="closeRoom">Close the room</button>' : '<button class="btn red block" data-act="leave">Leave</button>'}<button class="btn ghost block" data-act="close">Back</button></div>`);
}
function rulesSheet() {
  sheet(`<h2>How it works</h2><ol><li>Everyone joins on their own phone. The host plays too.</li><li>Tick the things you have. Challenges you cannot do never come up.</li><li>The card tells you what to do and what you need. Place a bet if you dare, then press Ready.</li><li>Closest, fastest or best gets <b>5</b> points, then <b>3</b>, then <b>1</b>.</li><li>Most points after the last round wins.</li></ol>
    <h3>Bets</h3><p>How close will you be? Hit it for <b>+1</b>, <b>+2</b> or <b>+4</b>. Miss it and lose <b>1</b>. Where there is nothing to measure, guess who wins for <b>+1</b>.</p>
    <h3>Bida</h3><p>Promise more than the last person, or drop out. The last one left has to do it: <b>3</b> points if it works, otherwise everyone else gets <b>1</b>.</p>
    <h3>Imposter</h3><p>A right vote gives <b>1</b>. An imposter who gets away takes <b>2</b>. A caught one can still guess for <b>1</b>.</p>
    <h3>Cheating</h3><p>If more than half of the others object, a result does not count.</p><button class="btn primary block" data-act="close">Got it</button>`);
}
// every challenge; the host switches them on and off, or picks the next one
function listSheet(mode = App.sheet || 'list') {
  App.sheet = mode;
  const v = App.view, host = v?.isHost, swap = mode === 'swap', off = v?.settings.off || [], n = v?.players.length || 0;
  const miss = (c) => { if (!v) return ''; const m = (c.items || []).filter((k) => !v.items.includes(k)); return n < (c.min || 2) ? `Needs ${c.min || 2} players` : m.length ? 'You need: ' + m.map((k) => ITEMS[k].toLowerCase()).join(', ') : ''; };
  sheet(`<h2>${swap ? 'Play another one' : `${CHALLENGES.length} challenges`}</h2>${swap ? `<button class="btn primary block" data-act="swapTo">${ico('shuffle')}Surprise us</button>` : ''}${Object.keys(PACKS).map((k) => { const l = CHALLENGES.filter((c) => c.pack === k && (!swap || (!miss(c) && !off.includes(c.id) && v.settings.packs.includes(k) && c.id !== v.r?.ch))); return l.length ? `<h3>${PACKS[k]}</h3><ul class="chl">${l.map((c) => { const m = miss(c), no = off.includes(c.id); return `<li class="${m || no ? 'dim' : ''}"><span><b>${esc(c.name)}</b><small>${esc(c.how)}</small>${c.items ? `<span class="tags">${tags(c)}</span>` : ''}${m ? `<em>${esc(m)}</em>` : ''}</span>${swap ? `<button class="btn sm" data-act="swapTo" data-id="${c.id}">Play</button>` : host && v.phase === 'lobby' ? `<button class="chip ${no ? '' : 'on'}" data-act="tog" data-id="${c.id}">${no ? 'Off' : 'On'}</button>` : ''}</li>`; }).join('')}</ul>` : ''; }).join('')}<button class="btn primary block stick" data-act="close">Close</button>`);
}
const FORFEITS = ['sing one full chorus, standing up', 'talk like a news reader for ten minutes', 'buy the next round of teh tarik', 'do the dishes', 'let the winner choose your profile photo for a day', 'dance for 30 seconds without music', 'call everyone Boss until tomorrow', 'do ten star jumps while naming fruits'];
function forfeitSheet() { sheet(`<h2>Last place has to</h2><textarea id="ff" rows="2" maxlength="90" placeholder="Agree on it before you start">${esc(App.view.settings.forfeit)}</textarea><div class="stack">${FORFEITS.map((f) => `<button class="btn sm block left" data-act="ffpick">${f}</button>`).join('')}</div><div class="row stick"><button class="btn grow" data-act="ffsave" data-none="1">Nothing</button><button class="btn primary grow" data-act="ffsave">Save</button></div>`); }
function drawQR(sel = '#qr') {
  try { const q = window.qrcode(0, 'M'); q.addData(inviteLink()); q.make(); $(sel).innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch (_) { $(sel)?.remove(); }
}
function inviteLink() { const b = App.bus ? App.bus.brokerIdx : 0; return `${location.origin}${location.pathname}?join=${App.code}${b > 0 ? '&b=' + b : ''}`; }

// ======================================================================
// input
// ======================================================================
function keepSettings(patch) { store.set('settings', { ...store.get('settings', {}), ...patch }); act({ type: 'settings', patch }); }
function readProfile() { const n = ($('#nameIn')?.value || '').trim().slice(0, 16); if (n) App.profile.name = n; store.set('profile', App.profile); return n; }
const failConnect = (e) => { console.error(e); toast('Could not connect. Check your internet and try again.'); teardown(); };
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-act]');
  if (!t || t.disabled) return;
  const a = t.dataset.act, v = App.view, D = t.dataset;
  if (!['swing', 'tally', 'found', 'out'].includes(a)) sfx.play('tap');
  switch (a) {
    case 'swing': { const d = $('.dial', t); d.classList.remove('sway'); void d.getBoundingClientRect(); d.classList.add('sway'); sfx.play('swing'); sfx.play('ngam', { delay: 0.95, vol: 0.7 }); vibrate(20); break; }
    case 'nextColor': readProfile(); App.profile.emoji = 'c' + ((Number(App.profile.emoji[1]) + 1) % 8); store.set('profile', App.profile); render(); break;
    case 'pickCamera': readProfile(); $('#camPick').click(); break;
    case 'pickGallery': readProfile(); $('#filePick').click(); break;
    case 'clearPhoto': readProfile(); App.profile.photo = null; store.set('profile', App.profile); render(); break;
    case 'hostInstead': readProfile(); go('home'); break;
    case 'doCreate': case 'doJoin': {
      sfx.unlock(); keepAwake();
      if (!readProfile()) { toast('Write your name first.'); $('#nameIn')?.focus(); return; }
      if (a === 'doJoin') {
        const code = ($('#codeIn')?.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (code.length !== 5) { toast('Room codes have 5 characters.'); $('#codeIn')?.focus(); return; }
        try { await clientJoin(code, params.get('b') != null && params.get('join') === code ? Number(params.get('b')) : null); } catch (err) { failConnect(err); }
      } else { go('connecting', { msg: 'Setting up the stall…' }); try { await hostCreate(); } catch (err) { failConnect(err); } }
      break;
    }
    case 'resumeHost': go('connecting', { msg: 'Reopening your room…' }); try { await hostResume(store.get('host')); } catch (err) { failConnect(err); } break;
    case 'rejoin': { const l = store.get('last'); readProfile(); try { await clientJoin(l.code, l.broker ?? null); } catch (err) { failConnect(err); } break; }
    case 'cancel': teardown(); break;
    case 'rules': rulesSheet(); break;
    case 'list': listSheet('list'); break;
    case 'close': closeSheet(); break;
    case 'yes': { const f = App.confirm; closeSheet(); f?.(); break; }
    case 'mute': sfx.setMuted(!sfx.muted); if ($('#modal').classList.contains('on')) menuSheet(); render(); break;
    case 'testSound': testSound(); break;
    case 'menu': menuSheet(); break;
    case 'share': { const link = inviteLink(); if (navigator.share) { try { await navigator.share({ title: 'NGAM!', text: `Join my NGAM! room, code ${App.code}`, url: link }); } catch (_) {} } else navigator.clipboard?.writeText(link).then(() => toast('Invite link copied.'), () => toast(link)); break; }
    case 'copy': navigator.clipboard?.writeText(inviteLink()).then(() => toast('Invite link copied.'), () => toast(inviteLink())); break;
    case 'showCode': sheet(`<h2>Room ${esc(App.code)}</h2><p>New players start with 0 points and join in the next round.</p><div class="qr lone" id="qr2"></div><button class="btn primary block" data-act="close">Done</button>`); drawQR('#qr2'); break;
    case 'has': { const k = D.k; App.has = App.has.includes(k) ? App.has.filter((x) => x !== k) : [...App.has, k]; store.set('has', App.has); act({ type: 'items', has: App.has }); render(); break; }
    case 'set': { const k = D.k, val = k === 'rounds' ? Number(D.v) : k === 'bets' ? D.v === 'true' : D.v; keepSettings({ [k]: val }); break; }
    case 'pack': { const s = v.settings.packs; keepSettings({ packs: s.includes(D.k) ? s.filter((x) => x !== D.k) : [...s, D.k] }); break; }
    case 'tog': { const s = v.settings.off; keepSettings({ off: s.includes(D.id) ? s.filter((x) => x !== D.id) : [...s, D.id] }); listSheet(); break; }
    case 'forfeitSheet': forfeitSheet(); break;
    case 'ffpick': $('#ff').value = t.textContent; break;
    case 'ffsave': keepSettings({ forfeit: D.none ? '' : $('#ff').value }); closeSheet(); break;
    case 'kick': act({ type: 'kick', target: D.id }); break;
    case 'addBot': addBot(); break;
    case 'start': case 'go': case 'next': case 'skip': case 'fair': act({ type: a }); break;
    case 'toLobby': act({ type: 'lobby' }); break;
    case 'swapSheet': listSheet('swap'); break;
    case 'swapTo': closeSheet(); act({ type: 'swap', id: D.id }); break;
    case 'bet': { const val = v.r.bk === 'near' ? Number(D.v) : D.v; App.bet = App.bet === val ? null : val; render(); break; }
    case 'ready': act({ type: 'ready', bet: App.bet }); break;
    case 'ready2': act({ type: 'ready' }); break;
    case 'found': sfx.play('ngam'); vibrate(60); if (far()) $('#shotPick').click(); else foundIt(); break;
    case 'out': act({ type: 'out' }); break;
    case 'myclock': { const el = $('#arena'); el.innerHTML = ''; App.ar = arena(el, { ...v, r: { ...v.r, p: {} } }, { act }); break; }
    case 'bid': act({ type: 'bid', n: Number(D.n) }); break;
    case 'raise': act({ type: 'raise', i: Number(D.i) }); break;
    case 'drop': act({ type: 'drop' }); break;
    case 'proved': act({ type: 'sub' }); break;
    case 'tally': $('#tally').textContent = Number($('#tally').textContent) + 1; sfx.play('key'); vibrate(8); break;
    case 'judge': act({ type: 'judge', ok: D.v === '1' }); break;
    case 'obj': act({ type: 'obj', target: D.id }); break;
    case 'vote': App.voteFor = v.no + D.id; act({ type: 'vote', target: D.id }); break;
    case 'pick': act({ type: 'pick', word: v.r.opts.find((w) => String(w) === D.w) }); break;
    case 'endGame': ask('End the game?', 'Whoever leads right now wins.', 'End it', () => act({ type: 'end' })); break;
    case 'closeRoom': ask('Close the room?', 'Everyone is sent home and the code stops working.', 'Close it', closeRoom); break;
    case 'leave': ask('Leave the room?', 'You can come back with the same code, but your points are gone.', 'Leave', () => { act({ type: 'leave' }); App.bus?.publish('av/' + App.me, null, { retain: true }); store.del('last'); setTimeout(teardown, 300); }); break;
    default: break;
  }
});
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeSheet(); });
// the secret is only visible while you hold it
document.addEventListener('pointerdown', (e) => { const s = e.target.closest('[data-peek]'); if (s) { e.preventDefault(); s.classList.add('open'); vibrate(10); } });
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => $$('.secret.open').forEach((s) => s.classList.remove('open')));
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.play,.home')) e.preventDefault(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); if (e.key === 'Enter' && e.target.id === 'codeIn') $('[data-act="doJoin"]')?.click(); });
document.addEventListener('input', (e) => {
  if (e.target.id === 'codeIn') e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (e.target.id === 'nameIn') { App.profile.name = e.target.value.trim().slice(0, 16); store.set('profile', App.profile); render(); }
});

// ---------- the clock: a small scale whose needle comes back to zero ----------
let lastSec = null;
setInterval(() => {
  const v = App.view, tm = $('#tm');
  if (!v || !App.endAt) return;
  const left = Math.max(0, App.endAt - Date.now()), sec = Math.ceil(left / 1000);
  if (tm) { tm.style.setProperty('--a', (-150 + 300 * Math.min(1, left / (v.span || 1))) + 'deg'); const t = tm.lastElementChild; if (t.textContent !== String(sec)) t.textContent = sec; tm.classList.toggle('low', sec <= 5); }
  if (sec !== lastSec) { if (sec > 0 && sec <= 5) sfx.play('tick', { vol: 0.7 }); lastSec = sec; }
}, 100);

// ======================================================================
// INTRO — the needle swings, then lands dead on; tap to skip
// ======================================================================
function showSplash() {
  const el = document.createElement('div'); el.id = 'splash';
  el.innerHTML = `<div class="hero">${dialHTML('sway')}<span class="pan"><b>NGAM!</b></span><i class="beta">BETA</i></div><div class="sp-by">made by <b>mnm</b></div><div class="sp-tap">tap to start</div>`;
  document.body.append(el); sfx.play('swing');
  const t1 = setTimeout(() => { el.classList.add('done'); sfx.play('ngam'); }, 1500);
  let over = false; const out = () => { if (over) return; over = true; clearTimeout(t1); sfx.unlock(); el.classList.add('out'); setTimeout(() => el.remove(), 420); };
  el.addEventListener('pointerup', out); setTimeout(out, 3800);
}

// ======================================================================
// start
// ======================================================================
function route() {
  const join = (params.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (join.length !== 5) { go('home'); return; }
  if (params.has('auto') && params.get('name')) { // test bench players join by themselves
    App.profile = { name: params.get('name').slice(0, 16), emoji: 'c' + (Number((params.get('emoji') || 'c1')[1]) || 0) };
    clientJoin(join).catch(failConnect); return;
  }
  const last = store.get('last');
  if (last && last.code === join && !last.host && store.get('id_' + join) && App.profile.name) { clientJoin(join, params.get('b') != null ? Number(params.get('b')) : last.broker ?? null).catch(failConnect); return; }
  go('home', { code: join });
}
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  let done = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!done && !App.mode && App.hadSW) { done = true; location.reload(); } });
  App.hadSW = !!navigator.serviceWorker.controller;
}
if (DEV || params.get('slot')?.startsWith('bench')) window.__ngam = { App, R, act, think };
if (!params.has('auto') && window.top === window) showSplash();
route();
