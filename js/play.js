// NGAM! — the things you do with your fingers. Each phone measures its own go, so nobody loses to a slow connection.
// arena(el, v, ctx) builds one challenge inside `el` and returns { update(view) }.
import { blob, clip, area, rngFrom, byId } from './challenges.js?v=1';
import { STEPS } from './engine.js?v=1';
import { sfx, vibrate } from './sfx.js?v=1';

const q = (s, el) => el.querySelector(s);
const clean = (n, d = 2) => String(Math.round(n * 10 ** d) / 10 ** d);
const nowOf = (e) => { const n = performance.now(), t = e.timeStamp; return t > 0 && t <= n && n - t < 500 ? t : n; }; // when the finger landed, not when the code ran

// ---------- how a result is written ----------
export function valueText(c, x, p) {
  if (!x) return c.kind === 'last' ? 'Still in' : 'No result';
  if (x.void) return 'Objected';
  if (x.early) return 'Too early';
  const v = x.v;
  if (v == null) return 'No result';
  switch (c.kind) {
    case 'stop': case 'blind': case 'hold': case 'bidstop': case 'buzzer': return v.toFixed(2) + ' s';
    case 'reflex': return Math.round(v) + ' ms';
    case 'angle': return Math.round(v) + '°';
    case 'half': return `${v.toFixed(1)} / ${(100 - v).toFixed(1)}`;
    case 'pour': return `${v.toFixed(1)}% of ${p.target}%`;
    case 'colour': return x.err != null ? `${x.err.toFixed(1)} off` : '';
    case 'number': return v === 1 ? '1 try' : v + ' tries';
    case 'taps': return v + ' taps';
    case 'dots': return clean(v);
    case 'find': return (v / 1000).toFixed(1) + ' s';
    case 'last': return 'Out at ' + Math.round(v / 1000) + ' s';
    case 'bring': case 'plate': return v === 1 ? '1 vote' : v + ' votes';
    default: return clean(v) + ' ' + c.unit;
  }
}

// ---------- the dial of a shop scale: logo, loader and clock ----------
export function dialHTML(cls = '') {
  const t = Array.from({ length: 41 }, (_, i) => { const a = ((-150 + i * 7.5) * Math.PI) / 180, big = i % 5 === 0, r = big ? 74 : 80, s = Math.sin(a), c = -Math.cos(a); return `<path d="M${(s * r).toFixed(1)} ${(c * r).toFixed(1)}L${(s * 87).toFixed(1)} ${(c * 87).toFixed(1)}" stroke-width="${big ? 4 : 1.8}"/>`; }).join('');
  return `<svg class="dial ${cls}" viewBox="-100 -100 200 200" aria-hidden="true"><circle r="97" class="d-rim"/><circle r="90" class="d-face"/><g class="d-ticks">${t}</g><path d="M-9 -69L0 -86L9 -69z" class="d-mark"/><g class="d-needle"><path d="M-4.5 24L-2 -70L2 -70L4.5 24z"/><circle r="10"/></g></svg>`;
}

// ---------- shared pieces ----------
function lead(el, then) {
  const o = document.createElement('div'); o.className = 'lead'; el.append(o);
  let n = 3;
  const step = () => { if (!o.isConnected) return; if (n) { o.innerHTML = `<b>${n}</b>`; sfx.play('count'); vibrate(20); n--; setTimeout(step, 700); } else { o.remove(); sfx.play('go'); then(); } };
  step();
}
function pad(el, { unit = '', decimals = false, max = 5, send = 'OK', onSend }) {
  let s = '';
  el.innerHTML = `<div class="typed"><b></b><i></i><small>${unit}</small></div><div class="np">${[1, 2, 3, 4, 5, 6, 7, 8, 9, decimals ? '.' : 'back', 0, 'send'].map((k) => `<button class="k ${k === 'send' ? 'send' : ''}" data-k="${k}" ${k === 'back' ? 'aria-label="Delete"' : ''}>${k === 'send' ? send : k === 'back' ? '&#9003;&#xFE0E;' : k}</button>`).join('')}</div>${decimals ? '<button class="k wide" data-k="back">Delete</button>' : ''}`;
  const key = (k) => {
    if (k === 'send') { if (s && s !== '.') { const n = Number(s); s = ''; paint(); onSend(n); } return; }
    if (k === 'back') s = s.slice(0, -1); else if (s.length < max && !(k === '.' && s.includes('.'))) s += k;
    sfx.play('key'); paint();
  };
  const paint = () => { const b = q('.typed b', el); if (b) b.textContent = s; };
  el.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; e.preventDefault(); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 110); key(b.dataset.k); });
  const kd = (e) => { if (!el.isConnected) { document.removeEventListener('keydown', kd); return; } if (e.target.matches('input,textarea') || e.ctrlKey) return; const k = e.key === 'Enter' ? 'send' : e.key === 'Backspace' ? 'back' : /^[0-9.]$/.test(e.key) ? e.key : null; if (k && (k !== '.' || decimals)) { e.preventDefault(); key(k); } };
  document.addEventListener('keydown', kd);
}
// a big press button that reacts to the finger landing (and to the space bar)
function onPress(el, b, fn) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 120); fn(nowOf(e), e); });
  const kd = (e) => { if (!b.isConnected) { document.removeEventListener('keydown', kd); return; } if (e.key === ' ' && !e.repeat) { e.preventDefault(); fn(nowOf(e), e); } };
  document.addEventListener('keydown', kd);
}
const svgPoint = (svg, e) => { const m = svg.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return [p.x, p.y]; };
const path = (l) => 'M' + l.map(([x, y]) => x.toFixed(3) + ' ' + y.toFixed(3)).join('L') + 'z';

// ---------- the challenges ----------
function clock(el, p, done, hideAt) {
  el.innerHTML = `<div class="target"><small>Stop at</small><b>${p.target != null ? p.target.toFixed(2) : ''}</b></div><div class="clock"><b>0.00</b></div><button class="press"><span>STOP</span></button>`;
  if (p.target == null) q('.target', el).remove();
  const b = q('.clock b', el); let t0 = null, over = false;
  if (hideAt === 0) b.textContent = '?.??';
  const end = (v) => { if (over) return; over = true; sfx.play('stop'); vibrate(60); done(Math.round(v * 100) / 100); };
  onPress(el, q('.press', el), (t) => { if (t0 != null && t > t0) end((t - t0) / 1000); });
  lead(el, () => {
    t0 = performance.now(); let last = -1;
    const run = () => { if (over || !b.isConnected) return; const s = (performance.now() - t0) / 1000; if (s > 45) { end(s); return; } if (s < hideAt) { const x = s.toFixed(2); if (x !== last) b.textContent = last = x; requestAnimationFrame(run); } else { if (hideAt) { b.textContent = '?.??'; b.classList.add('gone'); } setTimeout(run, 500); } };
    run();
  });
}
const PLAY = {
  stop: (el, p, done) => clock(el, p, done, 1e9),
  blind: (el, p, done) => clock(el, p, done, 1.6),
  buzzer: (el, p, done) => clock(el, p, done, 0),
  bidstop: (el, p, done) => clock(el, p, done, 1e9),
  hold(el, p, done) {
    el.innerHTML = `<div class="target"><small>Hold for</small><b>${p.target} s</b></div><button class="press"><span>HOLD</span></button><p class="hint">It starts when your finger lands.</p>`;
    const b = q('.press', el); let t0 = null;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (t0 != null) return; t0 = nowOf(e); try { b.setPointerCapture(e.pointerId); } catch (_) {} b.classList.add('down'); q('span', b).textContent = '…'; sfx.play('go', { vol: 0.5 }); vibrate(30); });
    const up = (e) => { if (t0 == null) return; const v = (nowOf(e) - t0) / 1000; t0 = null; b.classList.remove('down'); if (v < 0.4) { q('span', b).textContent = 'HOLD'; q('.hint', el).textContent = 'Keep your finger down.'; return; } sfx.play('stop'); vibrate(60); done(Math.round(v * 100) / 100); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  },
  reflex(el, p, done) {
    el.innerHTML = '<button class="lamp"><span>Wait</span></button>';
    const b = q('.lamp', el); let t0 = null, over = false;
    onPress(el, b, (t) => { if (over || q('.lead', el)) return; over = true; if (t0 == null || t - t0 < 60) { b.classList.add('foul'); sfx.play('wrong'); vibrate(400); done(null, { early: true }); } else { sfx.play('stop'); done(Math.round(t - t0)); } });
    lead(el, () => setTimeout(() => { if (over) return; b.classList.add('go'); q('span', b).textContent = 'NOW'; requestAnimationFrame(() => { t0 = performance.now(); }); }, p.wait));
  },
  angle(el, p, done) {
    el.innerHTML = `<div class="target"><small>Turn it to</small><b>${p.target}°</b></div><svg class="fan" viewBox="-108 -108 216 132"><path d="M-100 0A100 100 0 0 1 100 0z" class="f-face"/><path d="M0 0H100" class="f-base"/><text x="86" y="17">0</text><g class="f-hand"><path d="M0 0H92"/><circle cx="92" r="13"/></g><circle r="7" class="f-pin"/></svg><button class="btn primary big block">Lock it</button><p class="hint">Drag the needle.</p>`;
    const s = q('.fan', el), h = q('.f-hand', el); let a = 90, on = false;
    const put = (e) => { const [x, y] = svgPoint(s, e); a = Math.max(0, Math.min(180, (Math.atan2(-y, x) * 180) / Math.PI)); if (y > 0) a = x > 0 ? 0 : 180; h.setAttribute('transform', `rotate(${-a})`); };
    h.setAttribute('transform', 'rotate(-90)');
    s.addEventListener('pointerdown', (e) => { e.preventDefault(); on = true; try { s.setPointerCapture(e.pointerId); } catch (_) {} put(e); }); s.addEventListener('pointermove', (e) => on && put(e)); s.addEventListener('pointerup', () => { on = false; });
    q('.btn', el).addEventListener('click', () => done(Math.round(a * 10) / 10));
  },
  half(el, p, done) {
    const b = blob(p.seed), all = area(b), w = Math.max(...b.flat().map(Math.abs)) * 1.22;
    el.innerHTML = `<div class="target"><small>One swipe</small><b>50 / 50</b></div><svg class="kuih" viewBox="${-w} ${-w} ${2 * w} ${2 * w}"><path d="${path(b)}" class="k-all"/><g class="k-cut"></g></svg><p class="hint">Swipe right across it.</p>`;
    const s = q('.kuih', el), g = q('.k-cut', el); let from = null, over = false;
    s.addEventListener('pointerdown', (e) => { if (over) return; e.preventDefault(); from = svgPoint(s, e); try { s.setPointerCapture(e.pointerId); } catch (_) {} });
    s.addEventListener('pointermove', (e) => { if (!from) return; const [x, y] = svgPoint(s, e); g.innerHTML = `<path class="k-line" d="M${from[0]} ${from[1]}L${x} ${y}"/>`; });
    s.addEventListener('pointercancel', () => { from = null; g.innerHTML = ''; });
    s.addEventListener('pointerup', (e) => {
      if (!from) return;
      const a = from, c = svgPoint(s, e); from = null; g.innerHTML = '';
      const l = clip(b, a, c), r = clip(b, c, a), v = (area(l) / all) * 100, len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 0.8 || v < 3 || v > 97) { q('.hint', el).textContent = 'Swipe all the way across the kuih.'; return; }
      over = true; const n = [(-(c[1] - a[1]) / len) * 0.13, ((c[0] - a[0]) / len) * 0.13];
      q('.k-all', el).remove(); g.innerHTML = `<path d="${path(l)}" class="k-half"/><path d="${path(r)}" class="k-half"/>`;
      sfx.play('cut'); vibrate(50); requestAnimationFrame(() => requestAnimationFrame(() => { g.children[0].style.transform = `translate(${n[0]}px,${n[1]}px)`; g.children[1].style.transform = `translate(${-n[0]}px,${-n[1]}px)`; }));
      q('.hint', el).textContent = `${v.toFixed(1)} / ${(100 - v).toFixed(1)}`;
      setTimeout(() => done(Math.round(v * 10) / 10), 1300);
    });
  },
  dots(el, p, done) {
    el.innerHTML = '<div class="tray"></div>';
    lead(el, () => {
      const r = rngFrom(p.seed), l = []; let guard = 0, gap = 8.6;
      while (l.length < p.target) { const x = 6 + r() * 88, y = 6 + r() * 88; if (l.every(([a, b]) => Math.hypot(a - x, b - y) > gap)) l.push([x, y]); if (++guard % 400 === 0) gap *= 0.95; }
      q('.tray', el).innerHTML = `<svg viewBox="0 0 100 100">${l.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.7"/><circle cx="${(x - 1.1).toFixed(1)}" cy="${(y - 1.2).toFixed(1)}" r=".9" class="shine"/>`).join('')}</svg>`;
      setTimeout(() => { if (!el.isConnected) return; el.innerHTML = '<h2>How many limes?</h2><div class="pd"></div>'; pad(q('.pd', el), { max: 3, onSend: (n) => done(n) }); sfx.play('stamp'); }, 3000);
    });
  },
  number(el, p, done, ctx) {
    el.innerHTML = '<div class="hilo"><b></b><small></small></div><div class="tried"></div><div class="pd"></div>';
    pad(q('.pd', el), { max: 3, send: 'Try', onSend: (n) => ctx.act({ type: 'guess', n }) });
    let seen = 0;
    return (v) => {
      const l = v.r.tries || [], z = l.at(-1); let a = 1, b = 100;
      for (const [n, s] of l) { if (s > 0) a = Math.max(a, n + 1); if (s < 0) b = Math.min(b, n - 1); }
      if (!q('.hilo', el)) return;
      q('.hilo b', el).textContent = !z ? '1 to 100' : z[1] > 0 ? 'Higher' : z[1] < 0 ? 'Lower' : 'Ngam!'; q('.hilo small', el).textContent = z ? `than ${z[0]}. It is between ${a} and ${b}.` : 'Type your first guess.';
      q('.tried', el).innerHTML = l.map(([n, s]) => `<i>${n}${s > 0 ? ' ↑' : s < 0 ? ' ↓' : ''}</i>`).join('');
      if (l.length > seen && seen + l.length) { const k = q('.hilo', el); k.classList.remove('pop'); void k.offsetWidth; k.classList.add('pop'); sfx.play(z[1] ? 'stamp' : 'ngam'); } seen = l.length;
    };
  },
  colour(el, p, done) {
    const css = ([h, s, l]) => `hsl(${h} ${s}% ${l}%)`;
    el.innerHTML = '<div class="swatch"></div>';
    lead(el, () => {
      q('.swatch', el).style.background = css(p.target);
      setTimeout(() => {
        if (!el.isConnected) return;
        const c = [Math.floor(Math.random() * 360), 60, 50]; // a random start, so it gives nothing away
        el.innerHTML = `<div class="swatch small"></div><div class="mix">${[['Colour', 359, 'hue'], ['Strength', 100, 'sat'], ['Light', 100, 'lum']].map(([t, m, k], i) => `<label><b>${t}</b><input type="range" min="0" max="${m}" value="${c[i]}" data-i="${i}" class="${k}"></label>`).join('')}</div><button class="btn primary big block">That's it</button>`;
        const paint = () => { q('.swatch', el).style.background = css(c); q('.sat', el).style.setProperty('--g', `linear-gradient(90deg, ${css([c[0], 0, c[2]])}, ${css([c[0], 100, c[2]])})`); q('.lum', el).style.setProperty('--g', `linear-gradient(90deg, #000, ${css([c[0], c[1], 50])}, #fff)`); };
        el.addEventListener('input', (e) => { c[e.target.dataset.i] = Number(e.target.value); paint(); }); paint(); sfx.play('stamp');
        q('.btn', el).addEventListener('click', () => done(c));
      }, 4000);
    });
  },
  taps(el, p, done) {
    el.innerHTML = `<div class="target"><small>Tap exactly</small><b>${p.target}</b></div><div class="tapbar"><i></i></div><button class="press"><span>TAP</span></button>`;
    let n = 0, on = false;
    onPress(el, q('.press', el), () => { if (on) { n++; sfx.play('key'); vibrate(8); } });
    lead(el, () => { on = true; q('.tapbar', el).classList.add('run'); setTimeout(() => { if (!el.isConnected) return; on = false; sfx.play('timeup'); done(n); }, 10000); });
  },
  pour(el, p, done) {
    el.innerHTML = `<svg class="glass" viewBox="0 0 120 170"><clipPath id="gl"><path d="M14 8L26 160H94L106 8z"/></clipPath><g clip-path="url(#gl)"><rect class="tea" x="0" y="160" width="120" height="170"/><rect class="foam" x="0" y="170" width="120" height="8"/></g><path d="M14 8L26 160H94L106 8" class="g-wall"/><path class="g-line" d="M4 ${160 - p.target * 1.5}H116"/></svg><button class="press pourb"><span>POUR</span></button><p class="hint">Hold to pour. Let go at the line.</p>`;
    const b = q('.press', el), tea = q('.tea', el), foam = q('.foam', el); let t0 = null, over = false, snd = 0;
    const lvl = (t) => Math.min(100, 13 * t + 7 * t * t);
    const run = () => { if (t0 == null || !el.isConnected) return; const l = lvl((performance.now() - t0) / 1000); tea.setAttribute('y', 160 - l * 1.5); foam.setAttribute('y', 156 - l * 1.5); if (performance.now() - snd > 170) { snd = performance.now(); sfx.play('pour'); } if (l >= 100) end(performance.now()); else requestAnimationFrame(run); };
    const end = (t) => { if (t0 == null || over) return; const l = lvl((t - t0) / 1000); over = true; t0 = null; tea.setAttribute('y', 160 - l * 1.5); foam.setAttribute('y', 156 - l * 1.5); b.classList.remove('down'); sfx.play('stop'); setTimeout(() => done(Math.round(l * 10) / 10), 900); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (over || t0 != null) return; t0 = nowOf(e); try { b.setPointerCapture(e.pointerId); } catch (_) {} b.classList.add('down'); run(); });
    b.addEventListener('pointerup', (e) => end(nowOf(e))); b.addEventListener('pointercancel', () => end(performance.now()));
  },
};

export function arena(el, v, ctx) {
  const c = byId(v.r.ch);
  let up = null;
  const done = (val, x = {}) => ctx.act({ type: 'sub', v: val, ...x });
  if (c.kind === 'report') {
    el.innerHTML = `${c.goal ? `<div class="target"><small>Target</small><b>${c.goal(v.r.p)}</b></div>` : ''}<p class="big">${c.how}</p><div class="pd"></div>`;
    const ready = () => { q('.pd', el).innerHTML = '<button class="btn primary big block">Type my result</button><button class="btn ghost block">No result</button>'; const [a, b] = el.querySelectorAll('.pd button'); a.onclick = () => { q('.pd', el).replaceWith(Object.assign(document.createElement('div'), { className: 'pd' })); q('.pd', el).insertAdjacentHTML('beforebegin', `<h3>${c.ask}</h3>`); pad(q('.pd', el), { unit: c.unit, decimals: c.better !== 'high', max: 6, send: 'Send', onSend: (n) => done(n) }); q('.big', el)?.remove(); sfx.play('tap'); }; b.onclick = () => done(null); };
    ready();
  } else up = PLAY[c.kind](el, v.r.p, done, ctx) || null;
  up?.(v);
  return { update: (w) => up?.(w) };
}
export const stepText = (c, i) => (i < 0 ? 'nothing yet' : c.kind === 'name' ? String(STEPS.name[i]) : 'within ' + STEPS.bidstop[i].toFixed(2) + ' s');
