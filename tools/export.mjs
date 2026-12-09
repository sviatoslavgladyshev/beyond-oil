// Rebuilds thumbs/, assets/stills/ and Beyond-Oil.pdf after the slides change.
//   npm i puppeteer-core   then   node tools/export.mjs
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.resolve(process.env.DECK || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const b = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
const p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.setViewport({ width: 1600, height: 900 });
await p.goto(pathToFileURL(path.join(ROOT, 'index.html')).href + '?nomotion');
await p.addStyleTag({ content: '#bar,#jump,#peek,#start,#black{display:none!important}#deck{border-radius:0!important}*{transition:none!important}' });
await p.evaluate(() => document.fonts.ready);
await Promise.all(['thumbs', 'assets/stills'].map(d => fs.promises.mkdir(path.join(ROOT, d), { recursive: true })));
const wait = ms => new Promise(r => setTimeout(r, ms));
const stops = await p.evaluate(() => deck.slides.flatMap((s, i) => Array.from({ length: deck.steps(s) + 1 }, (_, n) => {
  const a = (s.dataset.shot || '').split(' ').filter(Boolean), k = a[Math.min(n, a.length - 1)];
  return { i, n, id: s.id, still: k ? `${k}-${s.dataset.dark === '1' ? 'd' : 'l'}${s.dataset.glow ? 'g' : ''}` : '' };
})));

const done = new Set();
await p.evaluate(() => { window.pages = []; });
for (const s of stops) {
  await p.evaluate(s => deck.go(s.i, s.n, true), s);
  await wait(250);
  await p.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
  await p.screenshot({ path: path.join(ROOT, 'thumbs', `${s.id}-${s.n}.jpg`), type: 'jpeg', quality: 78, clip: { x: 0, y: 0, width: 1600, height: 900, scale: 0.6 } });
  if (s.still && !done.has(s.still)) {
    done.add(s.still);
    const url = await p.evaluate(() => { deck.draw(); return document.querySelector('#world').toDataURL('image/jpeg', 0.9); });
    fs.writeFileSync(path.join(ROOT, 'assets/stills', `${s.still}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  // keep a copy of this state for the PDF; a step that only adds to the one before replaces it
  await p.evaluate(s => {
    const sl = deck.slides[s.i], on = [...sl.querySelectorAll('[data-on]')], vis = on.map(e => e.classList.contains('vis'));
    const last = pages[pages.length - 1];
    const adds = last && last.i === s.i && last.still === s.still && last.vis.every((v, j) => !v || vis[j]) && !on.some((e, j) => vis[j] && !last.vis[j] && e.hasAttribute('data-panel'));
    const d = document.createElement('div');
    d.className = 'pg ' + document.body.className.replace(/\b(ready|full|idle|no-notes)\b/g, '');
    if (s.still) { const im = new Image(); im.src = `assets/stills/${s.still}.jpg`; im.className = 'bg'; d.append(im); }
    for (const e of [sl, document.querySelector('#leads'), document.querySelector('#strip'), document.querySelector('#foot')]) d.append(e.cloneNode(true));
    d.querySelectorAll('[data-on]:not(.vis)').forEach(e => e.remove());
    // whatever lies under a full-slide panel is dropped, so it cannot be selected or read aloud
    d.querySelectorAll('[data-panel]').forEach(e => { if (e.style.inset) { let x = e; while (x.previousElementSibling) x.previousElementSibling.remove(); } });
    const pg = { i: s.i, still: s.still, vis, d };
    if (adds) pages[pages.length - 1] = pg; else pages.push(pg);
  }, s);
}
const n = await p.evaluate(async () => {
  document.body.className = 'print';
  document.body.replaceChildren(...pages.map(x => x.d));
  const st = document.createElement('style');
  st.textContent = `@page{size:1600px 900px;margin:0}html,body{height:auto!important;overflow:visible!important;background:none!important;cursor:auto}
    .pg{position:relative;width:1600px;height:900px;overflow:hidden;break-after:page;break-inside:avoid;background:#EFE8DA;color:#171B1D;font-family:var(--text);-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .pg:last-child{break-after:auto}.pg.dark{background:#171B1D}.pg .bg{position:absolute;inset:0;width:1600px;height:900px}.pg *{animation:none!important}
    .pg button{font:inherit;color:inherit;background:none;border:0}`;
  // the reset above is kept below the deck's own rules
  document.head.prepend(st);
  const css = [...document.styleSheets].find(s => s.href?.endsWith('deck.css'));
  const txt = await (await fetch('assets/deck.css')).text().catch(() => '');
  const own = document.createElement('style'); own.textContent = txt.replaceAll('#deck', '.pg');
  if (txt) { css.disabled = true; document.head.append(own); }
  await Promise.all([...document.images].map(i => i.decode().catch(() => {})));
  return pages.length;
});
await p.emulateMediaType('screen');
await p.pdf({ path: path.join(ROOT, 'Beyond-Oil.pdf'), width: '1600px', height: '900px', printBackground: true, preferCSSPageSize: true, tagged: true, outline: false, timeout: 120000 });
console.log(`${stops.length} thumbnails, ${done.size} stills, ${n} PDF pages`);
await b.close();
