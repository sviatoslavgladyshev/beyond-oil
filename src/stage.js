// The stage: slides, steps, camera, transitions and builds. The viewer around it is in viewer.js.
import { World, SHOTS, makeCamera, project, aim } from './world.js';
import { charts } from './charts.js';
import { viewer } from './viewer.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const deck = $('#deck'), canvas = $('#world'), still = $('#still'), leads = $('#leads');
const slides = $$('.slide');
const SECTIONS = ['Question', 'Heritage', 'Material future', 'Spectacle and recognition', 'Petroleum foundations', 'Conclusion'];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || params.has('nomotion');
const OUT = 'cubic-bezier(.22,1,.36,1)', MOVE = 'cubic-bezier(.62,0,.18,1)';

let cur = -1, step = 0, world = null, cam = makeCamera(), raf = 0, liveRaf = 0, size = '';
const st = { p: [...SHOTS.oil.p], t: [...SHOTS.oil.t], f: 34, o: [0, 0], dark: 0, glow: 0 };

// ---------- 3D, with a static fallback ----------
function useStills() {
  world = null;
  document.body.classList.add('static');
  if (cur >= 0) setStill();
}
if (params.has('static')) useStills();
else {
  try {
    world = new World(canvas);
    cam = world.cam;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); useStills(); });
  } catch (e) {
    console.warn('3D unavailable, using still images', e);
    useStills();
  }
}
const steps = s => +(s.dataset.steps || 0);
function shotOf(s, n) {
  const a = (s.dataset.shot || '').split(' ').filter(Boolean);
  return a.length ? a[Math.min(n, a.length - 1)] : null;
}
function setStill() {
  const s = slides[cur], k = shotOf(s, step);
  still.style.opacity = k ? 1 : 0;
  if (k) still.src = `assets/stills/${k}-${s.dataset.dark === '1' ? 'd' : 'l'}${s.dataset.glow ? 'g' : ''}.jpg`;
}

// ---------- layout ----------
function resize(scale) {
  if (world) {
    const dpr = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(1600 * scale), h = Math.round(900 * scale);
    if (w < 2 || size === `${w},${h},${dpr}`) return;
    size = `${w},${h},${dpr}`;
    world.size(w, h, dpr);
    canvas.style.width = '1600px';
    canvas.style.height = '900px';
  }
  draw();
}
function draw() {
  aim(cam, st);
  if (world) { world.dark = st.dark; world.glow = st.glow; world.render(st.t[0]); }
  placeLeads();
}

// Leader lines run from each floating annotation to a point on the model.
const isOn = e => {
  const [a, b] = (e.dataset.on || '0').split('-').map(Number);
  return step >= a && (b === undefined || step <= b);
};
let lines = [];
function buildLeads(animate) {
  leads.textContent = ''; lines = [];
  const NS = 'http://www.w3.org/2000/svg';
  for (const n of $$('.note[data-at]', slides[cur])) {
    if (n.dataset.on && !isOn(n)) continue;
    const path = document.createElementNS(NS, 'path'), dot = document.createElementNS(NS, 'circle');
    path.setAttribute('pathLength', 1); dot.setAttribute('r', 5);
    leads.append(path, dot);
    // layout coordinates, so builds in progress and the window scale make no difference
    const side = n.dataset.from || 'bottom', L = n.offsetLeft, T = n.offsetTop;
    lines.push({ path, dot, at: n.dataset.at.split(',').map(Number), pod: n.hasAttribute('data-pod'), x: L + 1, y: side === 'top' ? T - 10 : T + n.offsetHeight + 10 });
    if (animate && !reduce) {
      const delay = (lines.length - 1) * 160;
      path.animate([{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: 650, delay, easing: OUT, fill: 'backwards' });
      dot.animate([{ r: '0px' }, { r: '8px', offset: 0.7 }, { r: '5px' }], { duration: 420, delay: delay + 480, fill: 'backwards' });
    }
  }
  placeLeads();
}
function placeLeads() {
  for (const l of lines) {
    const a = project(cam, l.pod && world ? [world.podX, l.at[1], l.at[2]] : l.at);
    l.path.setAttribute('d', `M${l.x} ${l.y}L${a.x} ${a.y}`);
    l.dot.setAttribute('cx', a.x); l.dot.setAttribute('cy', a.y);
  }
}

// ---------- live parts of the model: pod cars shuttle, a pulse runs along the pipeline ----------
let t0Live = 0;
function live(on) {
  cancelAnimationFrame(liveRaf);
  if (!on || !world || reduce) return;
  t0Live ||= performance.now();
  const f = t => {
    if (!world) return;
    world.tick((t - t0Live) / 1000);
    if (!raf) draw();
    liveRaf = requestAnimationFrame(f);
  };
  liveRaf = requestAnimationFrame(f);
}

// ---------- builds ----------
let running = [];
const anim = (el, frames, o) => { const a = el.animate(frames, { fill: 'backwards', easing: OUT, ...o }); running.push(a); return a; };
const counting = new Set();
function countUp(el, delay) {
  const full = el.dataset.full ||= el.textContent, m = full.match(/^(\D*)(\d+(?:\.\d+)?)(.*)$/);
  if (!m || +m[2] > 1000) return;
  const dec = (m[2].split('.')[1] || '').length, start = performance.now() + delay;
  counting.add(el);
  const f = t => {
    if (!counting.has(el)) return;
    const u = Math.min(1, Math.max(0, (t - start) / 1200)), e = 1 - Math.pow(1 - u, 4);
    el.textContent = u < 1 ? m[1] + (+m[2] * e).toFixed(dec) + m[3] : full;
    if (u < 1) requestAnimationFrame(f); else counting.delete(el);
  };
  requestAnimationFrame(f);
}
function settle() {
  running.forEach(a => a.cancel()); running = [];
  counting.forEach(el => { el.textContent = el.dataset.full; }); counting.clear();
}
const BLOCKS = 'h1,h2,h3,p,blockquote,cite,dt,dd,.photo,.num,.measure,svg';
const shown = (e, root) => { for (let x = e; x && x !== root; x = x.parentElement) if (x.dataset?.on && !isOn(x)) return false; return true; };
function play(roots, scope, delay) {
  if (reduce || !Element.prototype.animate) return;
  let k = 0;
  const seen = [];
  for (const root of roots) {
    const own = root.matches(BLOCKS) ? [root] : [];
    for (const el of [...own, ...$$(BLOCKS, root)]) {
      if (!shown(el, scope) || seen.some(s => s.contains(el))) continue;
      seen.push(el);
      if (el.matches('.credit,.cap,.model')) { anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: delay + 700 }); continue; }
      const d = delay + Math.min(k++, 14) * 75;
      if (el.matches('.photo')) {
        anim(el, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 1100, delay: d, easing: MOVE });
        const img = $('img', el);
        if (img) anim(img, [{ transform: 'scale(1.14)' }, { transform: 'none' }], { duration: 5200, delay: d });
      } else if (el.matches('[data-build=wipe]')) {
        anim(el, [{ clipPath: 'inset(-10% 100% -20% -2%)' }, { clipPath: 'inset(-10% -2% -20% -2%)' }], { duration: 1700, delay: d, easing: MOVE });
      } else if (el.matches('svg')) {
        if (el.hasAttribute('data-wipe')) anim(el, [{ clipPath: 'inset(-5% 100% -5% -2%)' }, { clipPath: 'inset(-5% -2% -5% -2%)' }], { duration: 1900, delay: d, easing: MOVE });
        else anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: d });
        $$('[data-grow]', el).forEach((r, i) => anim(r, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 900, delay: d + 150 + i * 130 }));
      } else {
        anim(el, [{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 800, delay: d });
        if (el.matches('.measure')) anim($('b', el), [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 1100, delay: d + 200 });
        (el.matches('.num') ? [el] : $$('.num', el)).forEach(n => countUp(n, d + 100));
      }
    }
  }
}

// Slides that stand on the model stay put while the camera travels. Opaque slides push in over it.
function transition(a, b, dir) {
  const A = !a.dataset.shot, B = !b.dataset.shot, o = { duration: 820, easing: MOVE };
  const run = (el, from, to, z) => {
    const v = { visibility: 'visible', opacity: 1, zIndex: z };
    running.push(el.animate([{ ...v, transform: `translateX(${from}%)` }, { ...v, transform: `translateX(${to}%)` }], o));
  };
  if (A && B) {
    if (dir > 0) { run(b, 100, 0, 4); run(a, 0, -30, 2); } else { run(a, 0, 100, 4); run(b, -30, 0, 2); }
  } else if (A) run(a, 0, -100 * dir, 4);
  else if (B) { run(b, 100 * dir, 0, 4); running.push(a.animate([{ visibility: 'visible', opacity: 1 }, { visibility: 'visible', opacity: 1 }], o)); } else return 250;
  return B ? 480 : 380;
}

// ---------- navigation ----------
function go(i, n = 0, instant = false) {
  i = Math.max(0, Math.min(slides.length - 1, i));
  const s = slides[i], prev = cur, was = step;
  n = n < 0 ? steps(s) : Math.min(n, steps(s));
  if (prev === i && was === n) return;
  settle();
  cur = i; step = n;
  slides.forEach((x, j) => { x.classList.toggle('on', j === i); x.toggleAttribute('inert', j !== i); });
  const fresh = [];
  for (const e of $$('[data-on]', s)) {
    const v = isOn(e);
    if (v && !e.classList.contains('vis')) fresh.push(e);
    e.classList.toggle('vis', v);
    e.setAttribute('aria-hidden', String(!v));
  }
  const ui = (s.dataset.ui || (s.dataset.dark === '1' ? 'dark' : 'light')).split(' ');
  document.body.classList.toggle('dark', ui[Math.min(n, ui.length - 1)] === 'dark');
  document.body.classList.toggle('strip', 'shot' in s.dataset || 'strip' in s.dataset);
  $('#pageno').textContent = `${s.dataset.n} / 20`;
  $$('#secs button').forEach((b, j) => b.setAttribute('aria-current', String(j === +s.dataset.sec)));
  $('#live').textContent = s.dataset.title;
  try { history.replaceState(null, '', `${location.search}#${i + 1}${n ? '.' + n : ''}`); } catch { /* some browsers refuse this for local files */ }

  if (!instant && !reduce) {
    if (prev !== i) {
      const leap = Math.abs(i - prev) > 1 || prev < 0;
      play([s], s, leap ? 200 : transition(slides[prev], s, Math.sign(i - prev)));
    } else if (n > was) {
      const panels = fresh.filter(e => e.hasAttribute('data-panel'));
      panels.forEach(e => anim(e, [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 750, easing: MOVE }));
      play(fresh.filter(e => !fresh.some(f => f !== e && f.contains(e))), s, panels.length ? 320 : 80);
    }
  }

  const k = shotOf(s, n);
  canvas.classList.toggle('off', !k || !world);
  if (!world) setStill();
  leads.classList.add('wait');
  cancelAnimationFrame(raf); raf = 0;
  delete document.body.dataset.ready;

  const T = k ? SHOTS[k] : st;
  const to = { p: [...T.p], t: [...T.t], f: T.f, o: [...T.o], dark: +(s.dataset.dark || 0), glow: s.dataset.glow ? 1 : 0 };
  const fr = { p: [...st.p], t: [...st.t], f: st.f, o: [...st.o], dark: st.dark, glow: st.glow };
  const dist = Math.hypot(...to.p.map((v, j) => v - fr.p[j]));
  const done = () => {
    raf = 0;
    if (k) Object.assign(st, to);
    draw();
    buildLeads(!instant);
    leads.classList.remove('wait');
    document.body.dataset.ready = `${cur + 1}.${step}`;
  };
  live(k && (s.dataset.glow || k.startsWith('masdar')));
  const same = dist < 0.01 && fr.o[0] === to.o[0] && fr.o[1] === to.o[1] && fr.dark === to.dark && fr.glow === to.glow;
  if (!k || instant || reduce || !world || prev < 0 || same) return done();

  const ms = Math.min(2600, 900 + dist * 14), t0 = performance.now(), lift = Math.min(dist * 0.1, 16);
  const frame = t => {
    const u = Math.min(1, Math.max(0, (t - t0) / ms));
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const mix = (a, b) => a + (b - a) * e;
    st.p = fr.p.map((v, j) => mix(v, to.p[j]));
    st.p[1] += Math.sin(Math.PI * e) * lift;
    st.t = fr.t.map((v, j) => mix(v, to.t[j]));
    st.f = mix(fr.f, to.f);
    st.o = fr.o.map((v, j) => mix(v, to.o[j]));
    st.dark = mix(fr.dark, to.dark);
    st.glow = mix(fr.glow, to.glow);
    if (u < 1) { draw(); raf = requestAnimationFrame(frame); } else done();
  };
  raf = requestAnimationFrame(frame);
}

// ---------- start ----------
SECTIONS.forEach((t, j) => {
  const b = document.createElement('button');
  b.textContent = t;
  b.tabIndex = -1;
  b.dataset.slide = slides.findIndex(s => +s.dataset.sec === j);
  $('#secs').append(b);
});
charts();
window.deck = { go, slides, steps, SHOTS, st, draw, get world() { return world; } };
viewer({ deck, slides, steps, SECTIONS, go, resize });
document.fonts?.ready.then(() => { draw(); buildLeads(false); });
