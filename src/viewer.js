// The viewer: timeline, grid, presenter window, clicker, phone remote.
// Adapted from the authors' earlier talk site (A Tale of Two Valleys).
export function viewer({ deck, slides, steps, SECTIONS, go: show, resize }) {
  // A stop is one press of the clicker: a slide, or a reveal within a slide.
  const stops = slides.flatMap((s, i) => Array.from({ length: steps(s) + 1 }, (_, n) => ({ s, i, n })));
  const N = stops.length;
  const firstStop = i => stops.findIndex(p => p.i === i);
  const numberOf = i => slides[i].dataset.n;
  const fromHash = () => {
    const [a, b] = location.hash.slice(1).split('.').map(Number), i = Math.max(0, Math.min(slides.length - 1, (a || 1) - 1));
    return firstStop(i) + Math.max(0, Math.min(steps(slides[i]), b || 0));
  };
  const hashOf = n => `#${stops[n].i + 1}${stops[n].n ? '.' + stops[n].n : ''}`;
  const $ = id => document.getElementById(id);
  const audience = new URLSearchParams(location.search).has('slides');   // the window shown on the projector
  const slidesId = new URLSearchParams(location.search).get('slides');
  let isPresenter = false;
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('beyondoil-deck') : null;
  const body = document.body;
  const hasNotes = slides.some(s => s.querySelector('aside'));
  body.classList.toggle('no-notes', !hasNotes);
  const local = location.protocol === 'file:';
  const origin = local ? '*' : location.origin;
  let cur = -1, atTimer;

  const notesOf = s => (s.querySelector('aside')?.textContent || '').trim();
  const thumb = n => `thumbs/${stops[n].s.id}-${stops[n].n}.jpg`;
  const titleOf = i => slides[i].dataset.title;

  // chapters come from data-section on the first slide of each part
  const chapters = [];
  stops.forEach((p, i) => {
    const name = SECTIONS[+p.s.dataset.sec];
    if (chapters[chapters.length - 1]?.name !== name) chapters.push({ name, from: i, to: i });
    chapters[chapters.length - 1].to = i;
  });

  // ---------- scale to window ----------
  function fit() {
    const st = $('stage').getBoundingClientRect();
    const full = audience || !!document.fullscreenElement || (innerHeight >= screen.height - 1 && innerWidth >= screen.width - 1);
    body.classList.toggle('full', full && !isPresenter);
    const pad = isPresenter ? 16 : full ? 0 : innerWidth < 720 ? 6 : 24;
    const k = Math.min((st.width - pad * 2) / 1600, (st.height - pad * 2) / 900);
    deck.style.transform = `translate(-50%,-50%) scale(${k})`;
    resize(k);
  }
  addEventListener('resize', fit);
  document.addEventListener('fullscreenchange', fit);

  // ---------- navigation with transitions ----------
  function go(n, opts = {}) {
    n = Math.max(0, Math.min(N - 1, n));
    if (n === cur) return;
    const next = stops[n].s;
    cur = n;
    show(stops[n].i, stops[n].n, !!opts.instant);
    renderInk();
    $('count').innerHTML = `${numberOf(stops[n].i)} <i>/ 19</i>`;
    $('bprev').disabled = n === 0;
    $('bnext').disabled = n === N - 1;
    chapters.forEach((c, i) => {
      const done = Math.max(0, Math.min(c.to - c.from + 1, n - c.from + 1));
      fills[i].style.width = `${(done / (c.to - c.from + 1)) * 100}%`;
    });
    $('scrub').setAttribute('aria-valuenow', n + 1);
    $('notes').textContent = notesOf(next) || 'No notes for this slide.';
    $('pnotes').textContent = notesOf(next);
    renderNext();
    tiles.forEach((a, i) => a.classList.toggle('cur', i === stops[n].i));
    if (chan && !opts.remote) chan.postMessage({ type: 'go', n });
    if (remoteSeen && !opts.fromRemote) { clearTimeout(atTimer); atTimer = setTimeout(sayWhere, 400); }
  }
  const step = d => go(cur + d);

  function renderNext() {
    if (!isPresenter) return;
    const wrap = $('nextwrap'), last = cur + 1 >= N;
    wrap.textContent = last ? 'End of talk' : '';
    wrap.classList.toggle('end', last);
    const nx = stops[cur + 1];
    $('nextlab').textContent = last ? 'Next' : nx.i === stops[cur].i ? 'Next · same slide, next step' : `Next · slide ${numberOf(nx.i)}, ${titleOf(nx.i)}`;
    if (last) return;
    const im = new Image(); im.alt = ''; im.src = thumb(cur + 1); wrap.append(im);
  }

  // ---------- chapter scrubber ----------
  const scrub = $('scrub'), peek = $('peek');
  scrub.setAttribute('aria-valuemin', 1); scrub.setAttribute('aria-valuemax', N);
  scrub.innerHTML = chapters.map(c => `<div class="ch" style="--n:${c.to - c.from + 1}"><b></b></div>`).join('');
  const fills = [...scrub.querySelectorAll('.ch b')];
  const segs = [...scrub.querySelectorAll('.ch')];
  function slideAtX(x) {
    for (let i = 0; i < chapters.length; i++) {
      const r = segs[i].getBoundingClientRect(), c = chapters[i], n = c.to - c.from + 1;
      if (x <= r.right + 1.5 || i === chapters.length - 1)
        return c.from + Math.max(0, Math.min(n - 1, Math.floor(((x - r.left) / r.width) * n)));
    }
    return 0;
  }
  function showPeek(x) {
    const i = slideAtX(x), r = scrub.getBoundingClientRect(), w = peek.offsetWidth;
    peek.querySelector('img').src = thumb(i);
    peek.querySelector('div').innerHTML = `<span>${numberOf(stops[i].i)}</span>`;
    peek.querySelector('div').append(titleOf(stops[i].i));
    peek.style.left = `${Math.max(10, Math.min(innerWidth - w - 10, x - w / 2))}px`;
    peek.style.bottom = `${innerHeight - r.top + 12}px`;
    peek.classList.add('on');
  }
  let scrubbing = false;
  scrub.addEventListener('pointermove', e => { showPeek(e.clientX); if (scrubbing) go(slideAtX(e.clientX), { instant: true }); });
  scrub.addEventListener('pointerleave', () => { if (!scrubbing) peek.classList.remove('on'); });
  scrub.addEventListener('pointerdown', e => { scrubbing = true; scrub.setPointerCapture(e.pointerId); go(slideAtX(e.clientX)); });
  scrub.addEventListener('pointerup', () => { scrubbing = false; peek.classList.remove('on'); });
  scrub.addEventListener('pointercancel', () => { scrubbing = false; peek.classList.remove('on'); });

  // ---------- overview ----------
  $('gridin').innerHTML = chapters.map(c => {
    let h = `<h2>${c.name}</h2><div class="tiles">`;
    for (let k = c.from; k <= c.to; k++) {
      const i = stops[k].i;
      if (stops[k].n) continue;
      h += `<a href="#${i + 1}" data-i="${i}"><img loading="lazy" src="${thumb(k)}" alt=""><span><b>${numberOf(i)}</b><em style="font-style:normal">${titleOf(i)}</em></span></a>`;
    }
    return h + '</div>';
  }).join('');
  const tiles = [...document.querySelectorAll('#grid a')];
  let sel = 0;
  const setSel = i => {
    sel = Math.max(0, Math.min(slides.length - 1, i));
    tiles.forEach((a, j) => a.classList.toggle('sel', j === sel));
    tiles[sel].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const closeOverlays = () => body.classList.remove('show-grid', 'show-help', 'show-notes');
  const toggleGrid = () => {
    body.classList.remove('show-help');
    if (body.classList.toggle('show-grid')) {
      setSel(stops[cur].i);
      tiles[sel].scrollIntoView({ block: 'center' });
    }
  };
  const openTile = i => { body.classList.remove('show-grid'); go(firstStop(i)); };
  $('grid').addEventListener('click', e => {
    e.stopPropagation();
    const a = e.target.closest('a');
    if (a) { e.preventDefault(); openTile(+a.dataset.i); }
    else body.classList.remove('show-grid');
  });
  const columns = () => {
    const t = tiles[sel].parentElement;
    return getComputedStyle(t).gridTemplateColumns.split(' ').length;
  };

  // ---------- controls ----------
  const toggle = c => body.classList.toggle(c);
  const fullOK = document.fullscreenEnabled || document.webkitFullscreenEnabled;
  if (!fullOK) $('bfull').style.display = 'none';
  const actions = {
    bprev: () => step(-1),
    bnext: () => step(1),
    bgrid: toggleGrid,
    bfull: () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(),
    bpres: () => openStart()
  };
  Object.entries(actions).forEach(([id, fn]) => { $(id).onclick = e => { fn(); e.currentTarget.blur(); }; });
  const setBlack = (on, remote) => {
    body.classList.toggle('black', on);
    if (chan && !remote) chan.postMessage({ type: 'black', on });
  };

  // ---------- start sheet: modes and displays ----------
  // A browser only reaches a second display through the Window Management API (Chrome and Edge).
  // Without it, the window has to be dragged across by hand, and the sheet says so.
  const canPlace = 'getScreenDetails' in window;
  let details = null, target = null, access = canPlace ? 'prompt' : 'none', startNote = '';
  const allScreens = () => details?.screens || [];
  const screenName = s => s.label || (s.isInternal ? 'Built-in display' : 'External display');
  const pickTarget = () => {
    const l = allScreens();
    if (l.includes(target)) return;
    target = l.find(s => !s.isInternal && s !== details.currentScreen) || l.find(s => !s.isInternal) || l.find(s => s !== details.currentScreen) || l[0] || null;
  };
  function renderStart() {
    const l = allScreens(), many = l.length > 1;
    const ext = !!window.screen.isExtended;
    const ask = canPlace && !details && access === 'prompt' && ext;
    let msg = '';
    if (startNote) msg = startNote;
    else if (ask) msg = 'A second display is connected. Allow access to use it.';
    else if (access === 'denied') msg = 'Display access is blocked. Allow “Window management” in the site settings, or drag the slides across yourself.';
    else if (!canPlace) msg = 'This browser cannot reach a second display. Use Chrome or Edge, or drag the slides across yourself.';
    else if (!many) msg = 'One display found. To use another, set it to Extended in System Settings → Displays.';
    $('dstatus').textContent = msg;
    const picker = $('picker'); picker.textContent = '';
    if (many) l.forEach(s => {
      const b = document.createElement('button');
      const name = document.createElement('span'); name.textContent = screenName(s);
      b.append(name);
      b.className = 'rowi' + (s === target ? ' on' : '');
      b.setAttribute('aria-pressed', s === target);
      b.onclick = () => { target = s; renderStart(); };
      picker.append(b);
    });
    $('picklabel').hidden = !many;
    $('prow').hidden = !isPresenter;
    $('allow').hidden = !ask;
    $('modes').hidden = ask;
    $('mpres').textContent = isPresenter ? 'Move slides here' : 'Start presenting';
  }
  async function loadDisplays(ask) {
    if (!canPlace) return renderStart();
    if (!details) {
      try { access = (await navigator.permissions.query({ name: 'window-management' })).state; } catch { access = 'prompt'; }
      if (access === 'granted' || (access === 'prompt' && ask)) {
        try {
          details = await window.getScreenDetails();
          access = 'granted';
          details.addEventListener('screenschange', onScreens);
          details.addEventListener('currentscreenchange', () => { startNote = ''; renderStart(); });
        } catch { access = 'denied'; }
      }
    }
    if (details) pickTarget();
    renderStart();
  }
  function openStart(note = '') {
    startNote = note;
    closeOverlays(); body.classList.add('show-start');
    renderStart(); loadDisplays(false);
  }
  const closeStart = () => { startNote = ''; body.classList.remove('show-start'); };
  async function fullscreenOn(screen) {
    if (document.fullscreenElement) await document.exitFullscreen();
    await document.documentElement.requestFullscreen(screen ? { screen } : {});
  }
  // Presenter: this window stays put and becomes the presenter view; the slides open as a new
  // window on the projector. The presenter view can therefore never leave the laptop.
  // kept for this tab, so a refresh picks the running show back up
  let pw = null, slidesFull = false, slidesOn = sessionStorage.getItem('beyondoil-slides-on') || '', firstPressUsed = false;
  let slidesAlive = false, currentSlides = sessionStorage.getItem('beyondoil-slides-id') || '';
  let autoFull = localStorage.getItem('beyondoil-autofull') !== '0';
  const NEXT_KEYS = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'MediaTrackNext'];
  async function startPresenter() {
    const id = String(Date.now());
    const url = `${location.pathname}?slides=${id}${hashOf(cur)}`;
    const others = allScreens().filter(s => s !== target);
    if (!target || !others.length) {
      closeStart();
      if (canPlace && access !== 'denied') return setPresenter(true);        // one display: switch in place
      stopSlides(id);
      pw = window.open(url, `slides${id}`, 'popup,width=1280,height=720');    // moved to the other display by hand
      if (!pw) return openStart('The slides window was blocked. Allow pop-ups for this site, then try again.');
      slidesOn = ''; rememberSlides(id);
      return setPresenter(true);
    }
    if (target === details.currentScreen)
      return openStart(`Move this window to ${screenName(others[0])} first, or choose it for the slides.`);
    closeStart();
    stopSlides(id);
    pw = window.open(url, `slides${id}`, `popup,fullscreen,left=${target.availLeft},top=${target.availTop},width=${target.availWidth},height=${target.availHeight}`);
    if (!pw) return openStart('The slides window was blocked. Allow pop-ups for this site, then try again.');
    slidesOn = screenName(target); slidesFull = false; firstPressUsed = false;
    rememberSlides(id);
    window.focus();
    setPresenter(true);
  }
  // closes any slides window, including one left over from before a page reload
  function stopSlides(keep) {
    chan?.postMessage({ type: 'end', keep });
    pw?.close(); pw = null; slidesFull = false; slidesAlive = false;
    if (!keep) { currentSlides = ''; slidesOn = ''; sessionStorage.removeItem('beyondoil-slides-id'); sessionStorage.removeItem('beyondoil-slides-on'); }
  }
  function rememberSlides(id) {
    currentSlides = id;
    sessionStorage.setItem('beyondoil-slides-id', id);
    sessionStorage.setItem('beyondoil-slides-on', slidesOn);
  }
  const slidesOpen = () => (pw && !pw.closed) || slidesAlive;
  async function resetDisplays() {
    stopSlides();
    setPresenter(false);
    details = null; target = null;
    await loadDisplays(false);
    openStart();
  }

  // A new window cannot go full screen by itself. A click or key press here lends it permission.
  function fullscreenSlides() {
    if (slidesFull || !slidesOpen()) return;
    if ((!pw || pw.closed) && currentSlides) { try { pw = window.open('', `slides${currentSlides}`); } catch { return; } }   // after a refresh
    if (!pw) return;
    try { pw.postMessage('fullscreen', { targetOrigin: origin, delegate: 'fullscreen' }); } catch {}
  }
  // A projector unplugged and plugged back in: put the slides back on it without leaving presenter mode.
  // Moving the existing window needs no click; if that fails, the next key or clicker press reopens them there.
  let pushPending = false;
  const otherScreens = () => allScreens().filter(s => s !== details?.currentScreen);
  function onScreens() {
    const had = target;
    pickTarget(); renderStart();
    if (audience || !isPresenter) return;
    if (!otherScreens().length) { slidesOn = ''; slidesFull = false; updateBanner(); return; }   // projector gone
    if (target && (target !== had || !slidesOn)) setTimeout(() => pushSlides(false), 1200);       // let the OS settle the new display
  }
  function pushSlides(byHand) {
    if (!isPresenter) return;
    pickTarget();
    if (!target || target === details?.currentScreen || !otherScreens().length) { updateBanner(); if (byHand) openStart(); return; }
    if ((!pw || pw.closed) && slidesOpen() && currentSlides && byHand) { try { pw = window.open('', `slides${currentSlides}`); } catch {} }
    let moved = false;
    if (pw && !pw.closed) {
      try { pw.moveTo(target.availLeft, target.availTop); pw.resizeTo(target.availWidth, target.availHeight); moved = true; } catch {}
    }
    const t = target;
    const verify = () => {
      let there = false;
      try { there = pw && !pw.closed && Math.abs(pw.screenX - t.availLeft) < 60 && Math.abs(pw.screenY - t.availTop) < 60; } catch {}
      if (there) {
        pushPending = false; slidesOn = screenName(t); slidesFull = false; firstPressUsed = false;
        rememberSlides(currentSlides); updateBanner(); flash(`Slides back on ${slidesOn}`);
        try { pw.postMessage('fullscreen', { targetOrigin: origin, delegate: 'fullscreen' }); } catch {}
      } else if (byHand) {
        pushPending = false; startPresenter();                       // reopen them there; this press allows it
      } else {
        pushPending = true; updateBanner(); flash('Display connected · press any key to show the slides there');
      }
    };
    moved ? setTimeout(verify, 400) : verify();
  }
  function updateBanner() {
    const live = slidesOpen();
    const p = $('ppush');
    if (p) {
      const two = isPresenter && canPlace && otherScreens().length > 0;
      p.hidden = !two || (live && !!slidesOn && !pushPending && target && slidesOn === screenName(target));
      p.classList.toggle('wait', pushPending);
      p.textContent = pushPending ? `Show slides on ${screenName(target || {})}` : 'Send slides to display';
    }
    $('pfs').hidden = !(live && slidesOn && !slidesFull);
    $('rehearse').textContent = !isPresenter || !live ? ''
      : slidesOn ? `Slides on ${slidesOn}`
      : 'Drag the slides onto the other display, click them and press F';
  }

  // Viewer | Presenter: the one control for changing mode
  async function switchMode(to) {
    if (to === (isPresenter ? 'presenter' : 'viewer')) return;
    if (to === 'viewer') {
      stopSlides();
      return setPresenter(false);
    }
    if (canPlace && !details) await loadDisplays(false);
    if (allScreens().length > 1) return startPresenter();
    if (!canPlace || access === 'denied' || (window.screen.isExtended && !details)) return openStart();
    setPresenter(true);
  }
  document.querySelectorAll('#seg button').forEach(b => { b.onclick = () => { switchMode(b.dataset.m); b.blur(); }; });
  $('pfs').onclick = fullscreenSlides;
  $('ppush').onclick = e => { pushSlides(true); e.currentTarget.blur(); };
  // With the setting on, the first key or clicker press fills the display and does not also change slide.
  addEventListener('keydown', e => {
    if (noteClicker(e)) return;
    if (pushPending && isPresenter && e.key !== 'Escape' && !e.repeat) { pushSlides(true); if (NEXT_KEYS.includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (!autoFull || e.key === 'Escape' || !slidesOpen() || !slidesOn || slidesFull) return;
    fullscreenSlides();
    if (!firstPressUsed && NEXT_KEYS.includes(e.key)) { firstPressUsed = true; e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  addEventListener('pointerdown', () => { if (autoFull) fullscreenSlides(); }, true);
  function setAutoFull(on) {
    autoFull = on;
    localStorage.setItem('beyondoil-autofull', on ? '1' : '0');
    $('sfull').setAttribute('aria-checked', on);
  }
  $('sfull').onclick = () => setAutoFull(!autoFull);
  setAutoFull(autoFull);
  setInterval(() => { if (pw?.closed) { pw = null; slidesAlive = false; updateBanner(); } }, 700);

  // the slides window
  let reportSlides = null;
  if (audience) {
    const report = () => chan?.postMessage({ type: 'slides', id: slidesId, full: !!document.fullscreenElement, black: body.classList.contains('black') });
    reportSlides = report;
    addEventListener('pagehide', () => chan?.postMessage({ type: 'slides-gone', id: slidesId }));
    addEventListener('message', e => {
      if ((local || e.origin === location.origin) && e.data === 'fullscreen') document.documentElement.requestFullscreen().catch(() => {});
    });
    document.addEventListener('fullscreenchange', report);
    const goFull = () => { if (localStorage.getItem('beyondoil-autofull') !== '0' && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); };
    addEventListener('keydown', goFull); addEventListener('pointerdown', goFull);
    report();
  }

  async function startSlides() {
    closeStart();
    stopSlides(); setPresenter(false);
    try { await fullscreenOn(target); }
    catch { openStart('Click Slides only again to continue.'); }
  }
  $('mpres').onclick = startPresenter;
  $('mslides').onclick = startSlides;
  $('mskip').onclick = closeStart;
  $('mreset').onclick = resetDisplays;
  $('pgear').onclick = () => openStart();
  $('rowhelp').onclick = () => { body.classList.remove('show-start'); body.classList.add('show-help'); };
  $('hclose').onclick = () => body.classList.remove('show-help');
  $('help').addEventListener('click', e => { if (e.target === $('help')) body.classList.remove('show-help'); });
  $('allow').onclick = () => loadDisplays(true);
  $('start').addEventListener('click', e => { if (e.target === $('start')) closeStart(); });
  window.screen.addEventListener?.('change', () => {
    if (body.classList.contains('show-start')) loadDisplays(false);
    else if (isPresenter && !audience && !details) loadDisplays(false).then(onScreens);   // a projector plugged in before display access was set up
  });

  // ---------- phone, tablet and watch remote ----------
  // The site is static, so phone and computer talk through public relays, on a private random channel.
  // First choice is MQTT over WebSocket (fast, no daily limit); ntfy.sh is the fallback and serves the
  // Apple Watch. Every command is answered with the slide now showing, so the phone knows it arrived
  // and resends through the other relay if it did not. It connects only after the remote is switched on.
  const RELAY = 'https://ntfy.sh/';
  let room = localStorage.getItem('beyondoil-room'), relay = null, remoteSeen = false, lastMid = '';
  let cmdIn = null, cmdOut = null, relayHeard = 0, relayDog = null;
  const heard = new Set();
  const newRoom = () => 'beyondoil-' + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  const sayNtfy = m => fetch(`${RELAY}${room}?cache=no`, { method: 'POST', body: m }).catch(() => {});
  const say = m => { if (!cmdOut?.send(m)) sayNtfy(m); };
  let replyNtfy = false;      // a phone that reached us through ntfy only hears answers there
  const sayWhere = () => { const m = `at:${cur}:${body.classList.contains('black') ? 1 : 0}:${isPresenter ? 'p' : 'v'}:${lastMid}`; if (replyNtfy || !cmdOut?.send(m)) sayNtfy(m); replyNtfy = false; };
  const remoteStatus = () => {};
  function onCommand(text, ntfyId) {
    const [cmd, from, name, mid] = String(text).split('~');
    const key = mid || ntfyId;
    if (!key || heard.has(key)) return;
    if (ntfyId && cmd !== 'ping') replyNtfy = true;
    heard.add(key); if (heard.size > 500) heard.delete(heard.values().next().value);
    if (!['next', 'prev', 'first', 'black', 'hello', 'ping', 'bye'].includes(cmd)) return;
    const id = from || 'watch';      // the watch Shortcuts send a bare command
    if (cmd === 'bye') return dropDevice(id);
    if (mid) lastMid = mid;
    if (cmd === 'next') go(cur + 1, { fromRemote: true });
    else if (cmd === 'prev') go(cur - 1, { fromRemote: true });
    else if (cmd === 'first') go(0, { fromRemote: true });
    else if (cmd === 'black') setBlack(!body.classList.contains('black'));
    if (id !== 'watch') { remoteSeen = true; clearTimeout(atTimer); atTimer = setTimeout(sayWhere, 30); }   // the answer is the receipt
    seeDevice(id, name || (id === 'watch' ? 'Apple Watch' : ''), CMD_NAMES[cmd]);
  }
  function openNtfy() {
    relay?.close();
    relay = new EventSource(`${RELAY}${room}/sse`);
    relayHeard = Date.now();
    relay.onopen = () => { relayHeard = Date.now(); say('hi'); };   // open remotes answer with hello
    relay.addEventListener('keepalive', () => { relayHeard = Date.now(); });
    relay.onerror = () => { if (relay?.readyState === 2) setTimeout(() => { if (relay?.readyState === 2) openNtfy(); }, 3000); };
    relay.onmessage = e => {
      relayHeard = Date.now();
      let d; try { d = JSON.parse(e.data); } catch { return; }
      if (d.event === 'message') onCommand(d.message, d.id);
    };
  }
  function connectRemote() {
    if (relay || audience) return;
    openNtfy();
    // ntfy sends a keepalive every 45 s; a silent stream is a dead one
    relayDog = setInterval(() => { if (relay && Date.now() - relayHeard > 100000) openNtfy(); }, 15000);
    connectLaser();
  }
  function disconnectRemote() {
    clearInterval(relayDog); relayDog = null;
    stopLaser(); relay?.close(); relay = null; remoteSeen = false;
    devices.clear(); renderDevices();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !relay) return;
    if (relay.readyState === 2 || Date.now() - relayHeard > 60000) openNtfy();
    laser?.kick?.(); cmdIn?.kick?.(); cmdOut?.kick?.();
  });
  // remotes connected through the relay, shown in the remote sheet, the toolbar and the presenter header
  const devices = new Map();
  const CMD_NAMES = { next: 'Next', prev: 'Back', first: 'First slide', black: 'Black screen' };
  const QUIET = 200000;       // a phone pings every 90 s while its page is open
  const CLICKER_ONLY = ['PageDown', 'PageUp', 'F5', 'MediaTrackNext', 'MediaTrackPrevious'];
  const ago = t => { const s = Math.round((Date.now() - t) / 1000); return s < 3 ? 'just now' : s < 60 ? `${s}s ago` : `${Math.floor(s / 60)}m ago`; };
  const isQuiet = (id, d) => id !== 'watch' && Date.now() - d.seen > QUIET;
  const statusItem = (id, d) => {
    const s = document.createElement('span');
    s.className = 'st' + (isQuiet(id, d) ? '' : ' on') + (d.fresh ? ' ping' : '');
    s.append(document.createElement('i'), d.name);
    return s;
  };
  function renderDevices() {
    const list = [...devices];
    const here = list.map(([id, d]) => {
      const s = statusItem(id, d);
      s.lastChild.textContent = `${d.name} ${isQuiet(id, d) ? 'not responding' : 'connected'}`;
      return s;
    });
    if (!here.length) { const s = document.createElement('span'); s.className = 'st'; s.append(document.createElement('i'), 'Phone not connected'); here.push(s); }
    $('pdevs').replaceChildren(...here);
    $('rdevs').replaceChildren(...list.map(([id, d]) => {
      const row = document.createElement('div'); row.className = 'rowi';
      const name = document.createElement('span'); name.textContent = d.name;
      const what = document.createElement('span');
      what.className = 'val' + (isQuiet(id, d) ? '' : ' ok');
      what.textContent = isQuiet(id, d) ? 'Not responding' : d.action ? `${d.action} · ${ago(d.seen)}` : 'Connected';
      row.append(name, what);
      return row;
    }));
    const phones = list.filter(([id]) => id !== 'watch');
    $('rtitle').textContent = phones.length ? `${phones[0][1].name} connected` : 'Scan to connect';
    $('rhint').textContent = phones.length ? 'Press Next to try it.' : 'Use your phone or tablet camera.';
    const names = list.map(([, d]) => d.name).join(', ');
    $('remval').textContent = names || (localStorage.getItem('beyondoil-remote-on') ? 'Waiting' : 'Off');
    $('remval').classList.toggle('ok', !!names);
    list.forEach(([, d]) => { d.fresh = false; });
    renderClicker();
  }
  // A clicker is plugged into the computer, so it has its own indicator, apart from the remotes.
  // Three ways to recognise one: USB identity (WebHID), keys only clickers send, and how brief a press is.
  let clickerAt = +sessionStorage.getItem('beyondoil-clicker-at') || 0, clickerFresh = false, hidDev = null, pairing = false, pairT;
  const clickerName = () => hidDev?.productName || 'Clicker';
  function renderClicker() {
    const on = !!clickerAt || !!hidDev;
    $('clkstate').textContent = pairing ? 'Press forward on the clicker' : hidDev ? clickerName() : on ? 'Detected' : 'Not detected';
    $('clkstate').classList.toggle('ok', on && !pairing);
    $('clkfind').hidden = on && !pairing;
    $('pclk').className = (on ? 'on' : '') + (clickerFresh ? ' ping' : '');
    $('pclk').replaceChildren(document.createElement('i'), on ? `${clickerName()} connected` : 'Clicker not detected');
    const st = [...devices].map(([id, d]) => statusItem(id, d));
    if (on) { const c = document.createElement('span'); c.className = 'st on' + (clickerFresh ? ' ping' : ''); c.append(document.createElement('i'), clickerName()); st.unshift(c); }
    $('bstat').replaceChildren(...st);
    clickerFresh = false;
  }
  function seeClicker() {
    if (!clickerAt && !hidDev) flash('Clicker detected');
    clickerAt = Date.now(); clickerFresh = true;
    sessionStorage.setItem('beyondoil-clicker-at', clickerAt);
    renderClicker();
  }
  const reportClicker = () => { if (audience) chan?.postMessage({ type: 'clicker' }); else seeClicker(); };
  const hidKey = d => `${d.vendorId}:${d.productId}`;
  async function loadHID() {
    if (!navigator.hid || audience) return;
    const saved = localStorage.getItem('beyondoil-clicker-hid');
    const known = await navigator.hid.getDevices().catch(() => []);
    hidDev = known.find(d => hidKey(d) === saved) || null;
    renderClicker();
    navigator.hid.addEventListener('connect', e => {
      if (hidKey(e.device) !== localStorage.getItem('beyondoil-clicker-hid')) return;
      hidDev = e.device; clickerFresh = true; flash(`${clickerName()} connected`); renderClicker();
    });
    navigator.hid.addEventListener('disconnect', e => {
      if (!hidDev || hidKey(e.device) !== hidKey(hidDev)) return;
      const n = clickerName(); hidDev = null; clickerAt = 0; sessionStorage.removeItem('beyondoil-clicker-at'); flash(`${n} disconnected`); renderClicker();
    });
  }
  async function detectClicker() {
    if (navigator.hid) {
      startNote = 'Choose your clicker in the list. If it is not there, press Cancel.'; renderStart();
      try {
        const [d] = await navigator.hid.requestDevice({ filters: [] });
        startNote = ''; renderStart();
        if (d) { hidDev = d; localStorage.setItem('beyondoil-clicker-hid', hidKey(d)); clickerFresh = true; flash(`${clickerName()} connected`); return renderClicker(); }
      } catch { startNote = ''; renderStart(); }
    }
    pairing = true; renderClicker();
    clearTimeout(pairT); pairT = setTimeout(() => { pairing = false; renderClicker(); }, 15000);
  }

  function seeDevice(id, name, action) {
    const known = devices.has(id);
    if (!known && devices.size >= 8) return;
    const d = devices.get(id) || {};
    Object.assign(d, { name: String(name || d.name || 'Remote').slice(0, 24), seen: Date.now(), fresh: !!action || !known });
    if (action) d.action = action;
    devices.set(id, d);
    if (!known) {
      flash(`${d.name} connected`);
      if (body.classList.contains('show-remote')) {
        $('rok').classList.remove('on'); $('rok').offsetWidth; $('rok').classList.add('on');
      }
    }
    renderDevices();
  }
  function dropDevice(id) {
    const d = devices.get(id);
    if (!d) return;
    devices.delete(id);
    flash(`${d.name} disconnected`);
    if (![...devices.keys()].some(k => k !== 'watch')) remoteSeen = false;
    renderDevices();
  }
  // Clickers that send arrow keys look like a keyboard, except that their presses last a few milliseconds.
  const SHARED_KEYS = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', ' ', 'Enter', 'Tab', 'Backspace'];
  const BRIEF_MS = 40;
  const learned = new Set(JSON.parse(localStorage.getItem('beyondoil-clicker-keys') || '[]'));
  const pressedAt = {};
  function noteClicker(e) {
    if (e.repeat) return false;
    const k = e.key;
    if (pairing && (SHARED_KEYS.includes(k) || CLICKER_ONLY.includes(k) || k === '.' || k === 'b')) {
      pairing = false; clearTimeout(pairT);
      learned.add(k); localStorage.setItem('beyondoil-clicker-keys', JSON.stringify([...learned]));
      seeClicker();
      e.preventDefault(); e.stopImmediatePropagation();     // a test press does not change slide
      return true;
    }
    pressedAt[k] = performance.now();
    if (CLICKER_ONLY.includes(k) || learned.has(k)) reportClicker();
    return false;
  }
  addEventListener('keyup', e => {
    const t = pressedAt[e.key]; delete pressedAt[e.key];
    if (t !== undefined && SHARED_KEYS.includes(e.key) && performance.now() - t <= BRIEF_MS) reportClicker();
  }, true);
  setInterval(renderDevices, 5000);

  // ---------- laser pointer, drawn from the phone ----------
  const dotEl = document.createElement('div'); dotEl.id = 'laser'; deck.append(dotEl);
  let laser = null, dotX = 0, dotY = 0, aimX = 0, aimY = 0, dotShown = false, dotLoop = 0, dotT;
  function dotFrame() {
    dotX += (aimX - dotX) * .3; dotY += (aimY - dotY) * .3;
    dotEl.style.transform = `translate(${dotX * 1600}px,${dotY * 900}px)`;
    dotLoop = dotShown ? requestAnimationFrame(dotFrame) : 0;
  }
  function showLaser(s) {
    clearTimeout(dotT);
    const off = () => { dotShown = false; dotEl.classList.remove('on'); };
    if (s === 'off') return off();
    const [x, y] = String(s).split(',').map(Number);
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return;
    if (!dotShown) { dotX = x; dotY = y; }
    aimX = x; aimY = y; dotShown = true;
    dotEl.classList.add('on');
    dotT = setTimeout(off, 1600);          // in case the final message is lost
    if (!dotLoop) dotLoop = requestAnimationFrame(dotFrame);
  }
  // Ink: the phone sends "k:<stroke>:<colour>:<points>" while drawing and the whole stroke as "K:…"
  // when the finger lifts (that one repairs anything lost on the way), "z" to undo and "c" to clear.
  // Points are x,y in 0–1 of the slide, joined by ";".
  const INK = { r: '#FF3B30', b: '#0D40A6', g: '#188038', y: '#F9AB00', w: '#FFFFFF', k: '#202124' };
  const inkSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  inkSvg.id = 'ink'; inkSvg.setAttribute('viewBox', '0 0 1600 900'); deck.append(inkSvg);
  const inks = new Map(), strokeAt = new Map(), inkSeen = new Set();     // slide index -> strokes; stroke id -> slide index
  const pathOf = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${(p[0] * 1600).toFixed(1)} ${(p[1] * 900).toFixed(1)}`).join('') + (pts.length === 1 ? 'l.1 0' : '');
  function renderInk() {
    inkSvg.replaceChildren(...(inks.get(stops[cur].i) || []).map(st => {
      const e = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      e.setAttribute('d', pathOf(st.pts)); e.setAttribute('stroke', INK[st.c] || INK.r); st.el = e; return e;
    }));
  }
  function showInk(s) {
    const [op, id, c, raw, seq] = String(s).split(':');
    if (op === 'c' || op === 'z' || op === 'k') {        // copies arrive through every broker: act once
      const key = s.length > 80 ? `${op}${id}${seq}` : s;
      if (inkSeen.has(key)) return;
      inkSeen.add(key); if (inkSeen.size > 400) inkSeen.delete(inkSeen.values().next().value);
    }
    const here = stops[cur].i;                           // drawings stay on their slide through its steps
    if (op === 'c') { inks.delete(here); return renderInk(); }
    if (op === 'z') { const l = inks.get(here); l?.pop(); return renderInk(); }
    if (op !== 'k' && op !== 'K' || !id) return;
    const pts = String(raw || '').split(';').map(q => q.split(',').map(Number)).filter(p => p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1);
    if (!pts.length) return;
    let at = strokeAt.get(id);
    if (at === undefined) { at = here; strokeAt.set(id, at); if (!inks.has(at)) inks.set(at, []); inks.get(at).push({ id, c, pts: [] }); }
    const st = inks.get(at)?.find(t => t.id === id);
    if (!st) return;                                   // undone or cleared meanwhile
    if (op === 'K') st.pts = pts; else st.pts.push(...pts);
    if (at !== here) return;
    if (st.el?.isConnected) st.el.setAttribute('d', pathOf(st.pts)); else renderInk();
  }
  const onLaser = s => {
    if (/^[kKzc](:|$)/.test(s)) { showInk(s); chan?.postMessage({ type: 'ink', s }); return; }
    showLaser(s); chan?.postMessage({ type: 'laser', s });
  };
  function connectLaser() {
    if (laser || audience) return;
    const start = () => {
      if (!relay || laser) return;
      laser = window.laserListen(`${room}/laser`, onLaser);
      cmdIn = window.laserListen(`${room}/up`, m => onCommand(m));
      cmdOut = window.laserSend(`${room}/down`, up => { if (up) say('hi'); });
    };
    if (window.laserListen) return start();
    const s = document.createElement('script'); s.src = 'assets/laser-link.js'; s.onload = start; document.head.append(s);
  }
  const stopLaser = () => { laser?.close(); cmdIn?.close(); cmdOut?.close(); laser = cmdIn = cmdOut = null; };

  let flashT;
  function flash(text) {
    $('jump').textContent = text; $('jump').classList.add('on');
    clearTimeout(flashT); flashT = setTimeout(() => $('jump').classList.remove('on'), 2500);
  }
  function loadQR() {
    return window.qrcode ? Promise.resolve() : new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = 'assets/qrcode.js'; s.onload = ok; s.onerror = no; document.head.append(s);
    });
  }
  async function drawQR() {
    if (local) { $('rqr').textContent = 'The phone remote needs the presentation to be opened from a web address, not from a file.'; return; }
    const url = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}remote.html#${room}`;
    $('rlink').href = url;
    try {
      await loadQR();
      const q = window.qrcode(0, 'M'); q.addData(url); q.make();
      $('rqr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
    } catch { $('rqr').textContent = 'QR code unavailable'; }
  }
  function openRemote() {
    closeOverlays(); body.classList.remove('show-start');
    if (!room) { room = newRoom(); localStorage.setItem('beyondoil-room', room); }
    localStorage.setItem('beyondoil-remote-on', '1');
    body.classList.add('show-remote');
    if (!local) connectRemote();
    drawQR(); renderDevices();
  }
  $('rowremote').onclick = openRemote;
  $('clkfind').onclick = detectClicker;
  $('pdevs').onclick = openRemote;
  $('pclk').onclick = () => openStart();
  loadHID();
  $('rclose').onclick = () => body.classList.remove('show-remote');
  $('remote').addEventListener('click', e => { if (e.target === $('remote')) body.classList.remove('show-remote'); });
  $('roff').onclick = () => { disconnectRemote(); localStorage.removeItem('beyondoil-remote-on'); body.classList.remove('show-remote'); };
  $('rnew').onclick = () => {
    disconnectRemote();
    room = newRoom(); localStorage.setItem('beyondoil-room', room);
    connectRemote(); drawQR();
  };

  // typing a number then Return jumps to that slide
  const CLICKER_KEYS = ['PageDown', 'PageUp', 'MediaTrackNext', 'MediaTrackPrevious', 'F5', '.'];
  let typed = '', typedT;
  const showTyped = () => {
    $('jump').innerHTML = `<i>Go to slide</i>${typed}`;
    $('jump').classList.toggle('on', !!typed);
    clearTimeout(typedT);
    typedT = setTimeout(() => { typed = ''; $('jump').classList.remove('on'); }, 2500);
  };

  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (audience && /^[pdngrsePDNGRSE?]$/.test(k)) return;      // the slides window only moves slides
    if (body.classList.contains('show-start')) {
      e.preventDefault();
      if (e.repeat) return;
      if (k === 'Enter' || k === 'F5') { if (!$('allow').hidden) $('allow').click(); else if (!e.target.closest?.('#start button')) startPresenter(); else e.target.click(); }
      else if (k === ' ' && e.target.closest?.('#start button')) e.target.click();
      else if (k === 'Tab') { e.preventDefault(); const f = [...$('start').querySelectorAll('button:not([hidden])')].filter(b => b.offsetParent); f[(f.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
      else if (!['Shift', 'Meta', 'Control', 'Alt'].includes(k)) closeStart();
      return;
    }
    // clickers: a held button repeats its key, which must not race through the deck
    if (e.repeat && CLICKER_KEYS.includes(k)) { e.preventDefault(); return; }
    // clicker "start" button (F5 or Shift+F5): full screen rather than reloading the page
    if (k === 'F5') { e.preventDefault(); if (fullOK && !document.fullscreenElement) actions.bfull(); return; }
    if (body.classList.contains('show-grid')) {
      const map = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns(), ArrowUp: -columns(), PageDown: 1, PageUp: -1, MediaTrackNext: 1, MediaTrackPrevious: -1 };
      if (k in map) { e.preventDefault(); setSel(sel + map[k]); return; }
      if (k === 'Enter' || k === ' ') { e.preventDefault(); openTile(sel); return; }
    }
    if (/^[0-9]$/.test(k)) { typed = (typed + k).slice(0, 3); showTyped(); return; }
    if (k === 'Enter' && typed) {
      e.preventDefault(); const n = parseInt(typed, 10); typed = ''; showTyped();
      const i = slides.findIndex(s => +s.dataset.n === n);
      if (i >= 0) go(firstStop(i));
      return;
    }
    if (body.classList.contains('black') && k !== 'f' && k !== 'F') { e.preventDefault(); setBlack(false); return; }
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'MediaTrackNext'].includes(k)) { e.preventDefault(); step(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'MediaTrackPrevious'].includes(k)) { e.preventDefault(); step(-1); }
    else if (k === 'Home') go(0);
    else if (k === 'End') go(N - 1);
    else if (k === 'f' || k === 'F') actions.bfull();
    else if (k === 'g' || k === 'G') toggleGrid();
    else if (k === 'n' || k === 'N') { if (!isPresenter && hasNotes) toggle('show-notes'); }
    else if (k === 'p' || k === 'P') switchMode(isPresenter ? 'viewer' : 'presenter');
    else if (k === 'd' || k === 'D') openStart();
    else if ((k === 's' || k === 'S') && isPresenter) pushSlides(true);
    else if (k === 'e' || k === 'E') onLaser(`c:${Date.now()}`);
    else if (k === 'r' || k === 'R') openRemote();
    else if (k === 'b' || k === 'B' || k === '.') setBlack(true);
    else if (k === '?') toggle('show-help');
    else if (k === 'Escape') { closeOverlays(); body.classList.remove('show-remote'); }
  });

  // click the right of a slide to advance, the left third to go back
  $('stage').addEventListener('click', e => {
    const link = e.target.closest('a');
    if (link) {                                    // slide links: sources open in a new tab, data-go jumps inside the deck
      return;
    }
    const jump = e.target.closest('#secs button');
    if (jump) return go(firstStop(+jump.dataset.slide));
    const r = $('stage').getBoundingClientRect();
    step(e.clientX < r.left + r.width * 0.3 ? -1 : 1);
  });
  $('black').addEventListener('click', () => setBlack(false));

  let tx = null;
  addEventListener('touchstart', e => { tx = e.touches[0].clientX; wake(); }, { passive: true });
  addEventListener('touchend', e => {
    if (tx === null || body.classList.contains('show-grid')) return;
    const dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
  });

  // hide controls and the cursor when idle
  let idle;
  const sleep = () => {
    if (isPresenter || $('bar').matches(':hover') || scrubbing) return wake();
    body.classList.add('idle');
  };
  function wake() { body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(sleep, 2800); }
  addEventListener('mousemove', wake); wake();

  // keep the main and presenter windows in step
  if (chan) chan.onmessage = e => {
    if (e.data?.type === 'go') go(e.data.n, { remote: true });
    if (e.data?.type === 'black') setBlack(e.data.on, true);
    if (e.data?.type === 'end' && audience && e.data.keep !== slidesId) window.close();
    if (e.data?.type === 'clicker' && !audience) seeClicker();
    if (e.data?.type === 'laser') showLaser(e.data.s);
    if (e.data?.type === 'ink') showInk(e.data.s);
    if (e.data?.type === 'who' && audience) reportSlides?.();
    if (e.data?.type === 'slides-gone' && !audience && e.data.id === currentSlides) { slidesAlive = false; slidesFull = false; updateBanner(); }
    if (e.data?.type === 'slides' && !audience) {
      slidesAlive = true; slidesFull = e.data.full;
      if (!currentSlides) currentSlides = e.data.id;
      if (e.data.black) setBlack(true, true);
      updateBanner();
      if (!slidesFull && autoFull) fullscreenSlides();   // works while the click that opened the window still counts
    }
  };

  // presenter header: elapsed time, wall clock, notes size
  let clockOn = false;
  function startClock() {
    if (clockOn) return; clockOn = true;
    const saved = JSON.parse(sessionStorage.getItem('beyondoil-timer') || 'null');
    let base = saved?.base ?? Date.now(), held = saved?.held ?? null, size = +localStorage.getItem('beyondoil-notes') || 22;
    const keep = () => {
      sessionStorage.setItem('beyondoil-timer', JSON.stringify({ base, held }));
      $('tpause').textContent = held === null ? 'Pause' : 'Resume';
      $('timer').classList.toggle('paused', held !== null);
    };
    document.documentElement.style.setProperty('--notes', size + 'px');
    const pad = v => String(v).padStart(2, '0');
    const tick = () => {
      const s = Math.floor(((held ?? Date.now()) - base) / 1000);
      $('timer').textContent = `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
      $('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };
    setInterval(tick, 500); tick(); keep();
    $('tpause').onclick = () => {
      if (held === null) held = Date.now(); else { base += Date.now() - held; held = null; }
      keep();
    };
    $('treset').onclick = () => { base = Date.now(); if (held !== null) held = base; keep(); tick(); };
    const font = d => {
      size = Math.max(16, Math.min(40, size + d));
      localStorage.setItem('beyondoil-notes', size);
      document.documentElement.style.setProperty('--notes', size + 'px');
    };
    $('timer').onclick = () => $('tpause').onclick();
    $('tsmall').onclick = () => font(-2);
    $('tlarge').onclick = () => font(2);
  }
  $('nsize').hidden = !hasNotes;
  const baseTitle = document.title;
  function setPresenter(on) {
    isPresenter = on;
    if (!audience) localStorage.setItem('beyondoil-mode', on ? 'presenter' : 'viewer');
    body.classList.toggle('presenter', on);
    document.title = on ? 'Presenter · ' + baseTitle : baseTitle;
    document.querySelectorAll('#seg button').forEach(b => {
      const active = (b.dataset.m === 'presenter') === on;
      b.classList.toggle('on', active); b.setAttribute('aria-pressed', active);
    });
    updateBanner();
    if (remoteSeen) { clearTimeout(atTimer); atTimer = setTimeout(sayWhere, 400); }
    if (on) { startClock(); renderNext(); if (!audience && canPlace && !details) loadDisplays(false).then(updateBanner); }
    fit(); wake();
  }

  addEventListener('hashchange', () => go(fromHash()));
  const firstVisit = !new URLSearchParams(location.search).has('nomotion') && !location.hash && !audience && matchMedia('(hover:hover)').matches && window.screen.isExtended;
  fit();
  go(fromHash(), { instant: true });
  body.classList.toggle('audience', audience);
  const resume = !audience && localStorage.getItem('beyondoil-mode') === 'presenter' && innerWidth > 720;
  if (!audience && room && localStorage.getItem('beyondoil-remote-on')) connectRemote();
  setPresenter(resume);
  if (resume) chan?.postMessage({ type: 'who' });      // is a slides window still open from before the refresh?
  fit();
  renderDevices();
  if (firstVisit && !resume) openStart();
  const ready = () => body.classList.add('ready');
  (document.fonts?.ready || Promise.resolve()).then(ready); setTimeout(ready, 1200);
}
