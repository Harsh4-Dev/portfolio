/*
 * garden.js — the koi garden theme. app.js renders the page;
 * this file puts a living pixel-art garden behind it (site/koi/), lays one sheet of liquid glass over
 * the whole window for the page to sit on (glass.js), adds a small sundial for the garden's hour and
 * season, and the corner button that lifts the glass away so only the garden is left. The page and the
 * garden change places in a ripple that spreads from the corner button.
 */
import { GlassLayer, PondSource } from './glass.js';
import { LAYOUTS } from './layouts.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;

/** Plain panels on the glass sheet (CSS only), and the small glass tiles that float over it in the window. */
const PANELS = `.era-note, .portrait, .stat, .tl-item, .card, .tag-group, .list-item, .gallery figure, .table-wrap,
  .contact > div:first-child, .contact-link, .empty, .rail`;
// the sundial sits on the right end of the menu bar's glass, and has glass of its own only while the page is away
const FIXED_TILES = '.nav, .dock-btn, .sundial';
const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];

// limit: how dark (light theme) or how bright (dark theme) the glass may get behind text, as relative luminance
const GLASS = {
  light: { dark: false, color: [0.93, 0.965, 0.95], tint: 0.12, limit: 0.56, frost: 0.84 },
  dark: { dark: true, color: [0.03, 0.08, 0.12], tint: 0.26, limit: 0.055, frost: 0.82 },
};
const between = (a, b) => a + Math.random() * (b - a);
const isDark = matchMedia('(prefers-color-scheme: dark)');
// people who ask their system for less transparency get a denser middle; the rim still bends the water
const lessClear = matchMedia('(prefers-reduced-transparency: reduce)');
/** The garden keeps the visitor's own time: open the page at night and it is night there too. */
const localHour = () => { const d = new Date(); return +(d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600).toFixed(3); };
const REAL_TIME = 1 / 120; // at speed 1 a garden day lasts 12 minutes, so this is the pace of a real day

/** A new garden for every page load. Everything is left to chance but the hour, and water never covers less than 57 %. */
function newScene(small) {
  const seed = Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('-');
  const any = () => Math.random().toFixed(2);
  return new URLSearchParams({
    seed,
    coverage: between(0.58, 0.74).toFixed(3), // the built garden can differ by 0.01; 0.74 is the most the garden can do
    winding: any(), bridges: any(), rocks: any(), plants: any(), canopy: any(),
    house: [0, 1, 2, 3, 4, 6, 7][Math.floor(Math.random() * 7)], // none, dojo, tea pavilion, shrine, viewing deck, tea house, shoin
    season: Math.floor(Math.random() * 4),
    mist: Math.random() < 0.5 ? 0 : between(0, 0.7).toFixed(2), // half the days are clear
    flow: between(0.3, 2).toFixed(2),
    koi: Math.round(small ? between(6, 20) : between(8, 40)),
    minnows: Math.round(between(0, small ? 60 : 120)),
    hour: localHour(),
    speed: REAL_TIME.toFixed(5),
    canvas: 1, // the largest canvas, 640 x 360, on every screen
  }).toString();
}

// ---------------------------------------------------------------- the era diagrams, as pixels

/** Draws the architectures of layouts.js on a tiny canvas. New shapes grow out of the old one. */
function pixelDiagram(canvas, still) {
  const W = (canvas.width = 104), H = (canvas.height = 64), g = canvas.getContext('2d');
  let from = [], to = [], edges = [], t0 = 0, busy = false, visible = true;
  const place = ({ nodes }) => {
    const pts = nodes.map(({ p: [x, y, z], c, s }) => ({ x: x + z * 0.34, y: -y + z * 0.2, c, s }));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.min((W - 12) / (x1 - x0 || 1), (H - 12) / (y1 - y0 || 1));
    return pts.map((p) => ({ ...p, x: W / 2 + (p.x - (x0 + x1) / 2) * k, y: H / 2 + (p.y - (y0 + y1) / 2) * k }));
  };
  const line = (a, b) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(a.x + (b.x - a.x) * i / n), Math.round(a.y + (b.y - a.y) * i / n), 1, 1);
  };
  function draw(now) {
    busy = false;
    const t = still ? 1 : Math.min(1, Math.max(0, now - t0) / 900), e = 1 - (1 - t) ** 3;
    const css = getComputedStyle(canvas), ink = css.color, accent = css.getPropertyValue('--accent');
    const at = to.map((n, i) => {
      const o = from.length ? from[i % from.length] : { x: W / 2, y: H / 2 };
      return { ...n, x: o.x + (n.x - o.x) * e, y: o.y + (n.y - o.y) * e };
    });
    g.clearRect(0, 0, W, H);
    g.fillStyle = ink;
    g.globalAlpha = (edges.length > 60 ? 0.16 : 0.3) * e;
    for (const [a, b] of edges) line(at[a], at[b]);
    g.globalAlpha = 1;
    if (t === 1 && !still) {
      // signals on their way
      g.fillStyle = accent;
      for (let k = 0; k < 5; k++) {
        const s = now / 900 + k * 0.37, [a, b] = edges[(Math.floor(s) * 31 + k * 17) % edges.length], f = s % 1;
        g.fillRect(Math.round(at[a].x + (at[b].x - at[a].x) * f), Math.round(at[a].y + (at[b].y - at[a].y) * f), 2, 2);
      }
    }
    for (const n of at) {
      const r = n.s > 0.9 ? 6 : n.s > 0.45 ? 4 : n.s > 0.38 ? 3 : 2, x = Math.round(n.x - r / 2), y = Math.round(n.y - r / 2);
      g.fillStyle = n.c === 2 ? accent : ink;
      g.fillRect(x, y, r, r);
      if (n.c === 1 && r > 2) g.clearRect(x + 1, y + 1, r - 2, r - 2);
    }
    if (!still && visible) { busy = true; setTimeout(() => requestAnimationFrame(draw), 50); }
  }
  const start = () => { if (!busy && to.length) { busy = true; requestAnimationFrame(draw); } };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(canvas);
  isDark.addEventListener('change', () => setTimeout(start, 60));
  return {
    setShape(name) {
      const layout = (LAYOUTS[name] || LAYOUTS.constellation)();
      from = to; to = place(layout); edges = layout.edges; t0 = performance.now();
      start();
    },
  };
}

// ---------------------------------------------------------------- start

export function startGarden({ T, F, reduced, heroShape, introSeconds }) {
  const small = Math.min(innerWidth, innerHeight) < 700;
  const rail = $('#rail'), modal = $('#modal');

  // --- what only this theme has: pixel diagrams and the dock in the corner
  const addDiagram = (host) => {
    const c = document.createElement('canvas');
    c.className = 'pixel-diagram';
    c.setAttribute('aria-hidden', 'true');
    host.prepend(c);
    return pixelDiagram(c, reduced);
  };
  const note = $('#era-note');
  if (note && F('show_scene')) addDiagram(note).setShape(heroShape);
  const railDiagram = rail && F('show_scene') ? addDiagram(rail) : null;

  const dock = document.createElement('div');
  dock.className = 'dock';
  dock.innerHTML = `<p class="dock-hint" id="dock-hint" role="status"></p>
    <p class="dock-pointer" id="dock-pointer" aria-hidden="true"><i>i</i><span></span><svg viewBox="0 0 9 11" width="18" height="22" shape-rendering="crispEdges"><path fill="currentColor" d="M4 0h1v7h1v-1h1v-1h1v-1h1v2h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-2h1v1h1v1h1v1h1z"/></svg></p>
    <button type="button" class="dock-btn" id="dock-feed" hidden></button>
    <button type="button" class="dock-btn" id="dock-render"></button>
    <button type="button" class="dock-btn" id="dock-toggle" aria-keyshortcuts="Escape"><span class="dock-icon" aria-hidden="true"></span><span class="dock-label"></span></button>`;
  document.body.append(dock);
  const toggle = $('#dock-toggle'), feed = $('#dock-feed'), render = $('#dock-render'), hint = $('#dock-hint');
  feed.textContent = T('garden_feed', 'Feed the koi');
  const label = (on) => {
    $('.dock-label', toggle).textContent = on ? T('garden_show', 'Show the page') : T('garden_hide', 'See only the garden');
    toggle.title = on ? T('garden_show_title', 'Bring the page back (Esc)') : T('garden_hide_title', 'Hide the page and look at the garden');
  };
  // past the hero the button folds to its icon, out of the way of the text
  // on a phone it is folded from the start, so it covers less of the text
  // and while it would sit over the hero's card
  const eraNote = $('.era-note');
  const overCard = () => {
    if (!eraNote) return false;
    const a = eraNote.getBoundingClientRect(), b = dock.getBoundingClientRect();
    return a.right > b.right - 240 && a.bottom > b.top - 12 && a.top < b.bottom + 12; // the open button's width, so it does not flicker
  };
  const fold = () => dock.classList.toggle('folded', (scrollY > innerHeight * 0.4 || innerWidth < 600 || overCard()) && !watching);

  // theme-boot.js has hidden the page already when the garden is to be seen on its own first
  let intro = root.classList.contains('watching'), watching = intro, sheetOn = !watching;
  let passing = false; // a ripple is crossing the window
  label(watching);
  render.hidden = !watching;
  // ?view=garden (the link on the GitHub profile) is for the garden alone: it stays until someone asks for the page
  const stay = intro && new URLSearchParams(location.search).get('view') === 'garden';
  const pointer = $('#dock-pointer');
  $('span', pointer).textContent = T('garden_pointer', 'My portfolio is in here');
  if (stay) {
    $('.dock-label', toggle).textContent = T('garden_portfolio', 'See my portfolio');
    feed.hidden = false;
  } else pointer.remove();
  addEventListener('scroll', fold, { passive: true });
  addEventListener('resize', fold);
  // how tall the footer is, so the last section and the footer fit one screen together (garden.css)
  const footer = $('#footer');
  const footHeight = () => { if (footer) root.style.setProperty('--foot', `${footer.offsetHeight}px`); };
  if (footer) new ResizeObserver(footHeight).observe(footer);
  requestAnimationFrame(fold);

  // --- the sundial: a pixel sun (or moon) on its arc over the horizon, and the season under it
  const dial = document.createElement('div');
  dial.className = 'sundial';
  dial.setAttribute('role', 'img');
  dial.hidden = true;
  // drawn on a 30 x 13 grid of art pixels, two screen pixels each, like the garden
  const ARC_R = 10, CX = 15, GY = 12;
  const arc = [];
  for (let k = 0; k <= 12; k++) {
    const a = Math.PI * k / 12;
    arc.push(`<rect x="${Math.round(CX + Math.cos(a) * ARC_R)}" y="${Math.round(GY - Math.sin(a) * ARC_R)}" width="1" height="1"/>`);
  }
  const px = (list) => list.map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1"/>`).join('');
  const SUN = `<rect x="-1" y="-1" width="3" height="3"/><g class="sd-rays">${px([[0, -3], [0, 3], [-3, 0], [3, 0], [-2, -2], [2, -2], [-2, 2], [2, 2]])}</g>`;
  const MOON = px([[-1, -2], [0, -2], [-2, -1], [-1, -1], [-2, 0], [-1, 0], [-2, 1], [-1, 1], [-1, 2], [0, 2]]);
  dial.innerHTML = `<svg viewBox="0 0 30 13" width="60" height="26" aria-hidden="true" shape-rendering="crispEdges" overflow="visible">
      <g class="sd-arc">${arc.join('')}</g><rect class="sd-ground" x="2" y="${GY}" width="26" height="1"/>
      <g class="sd-body"><g class="sd-sun">${SUN}</g><g class="sd-moon">${MOON}</g></g></svg>
    <span class="sd-season"><i></i><span></span></span>`;
  document.body.append(dial);
  const nav = $('#nav'), navLinks = $('#nav-links');
  function fitNav() {
    if (!nav || !navLinks) return;
    nav.classList.remove('tight');
    const tight = navLinks.scrollWidth > navLinks.clientWidth + 1;
    nav.classList.toggle('tight', tight);
    if (!tight) nav.classList.remove('open');
  }
  fitNav();
  addEventListener('resize', fitNav, { passive: true });
  document.fonts?.ready.then(fitNav);
  // the era diagram's hero note joins the hero's grid, so the two line up with the page's edges
  const heroInner = $('.hero-inner');
  if (note && heroInner) heroInner.append(note);

  // --- panels, tiles, the sheet of glass under the page and the canvas over it for the small tiles
  for (const el of $$(PANELS)) el.classList.add('panel');
  for (const el of [...$$(FIXED_TILES), $('.modal-card')]) el.classList.add('tile');
  const sheet = document.createElement('div');
  sheet.className = 'glass-sheet';
  const sheetCanvas = document.createElement('canvas'), windowCanvas = document.createElement('canvas'), cloudCanvas = document.createElement('canvas');
  sheetCanvas.className = 'glass-under';
  windowCanvas.className = 'glass-fixed';
  cloudCanvas.className = 'glass-cloud'; // over the page, under the menu bar: the ripple and the strip that hides what scrolls past the bar
  const sky = document.createElement('div');
  sky.className = 'cloud-sky';
  for (const c of [sheet, sky, sheetCanvas, windowCanvas, cloudCanvas]) { c.setAttribute('aria-hidden', 'true'); document.body.append(c); }

  // --- the garden, after the text has been painted: building a world takes about half a second
  let layers = [], pond = null, mouse = null, raf = 0;
  showStyle(false);
  const koi = document.createElement('koi-sanctuary');
  for (const [k, v] of Object.entries({ background: '', nametags: 'false', fps: stay ? '60' : '30', title: T('garden_title', 'A pixel-art koi garden'), scene: newScene(small), interactive: watching })) koi.setAttribute(k, v);
  const plant = () => {
    const s = document.createElement('script');
    s.src = new URL('../../koi/koi-sanctuary.js', import.meta.url).href;
    s.onload = () => document.body.prepend(koi);
    s.onerror = () => { console.warn('The garden could not be loaded; the page keeps its plain background.'); arrive(); };
    document.head.append(s);
  };
  requestAnimationFrame(() => setTimeout(plant, 60));
  const frame = () => koi.shadowRoot?.querySelector('iframe');

  const themeNow = () => {
    const g = isDark.matches ? GLASS.dark : GLASS.light;
    return lessClear.matches ? { ...g, tint: g.tint + 0.18, frost: 1 } : g;
  };
  function windowTileReady(el) {
    if (!modal.hidden) return false; // the dialog has this layer to itself
    if (el === dial) return !el.hidden && watching;
    if (el.closest('.dock')) return !el.hidden;
    return !watching;
  }

  function startGlass() {
    pond = new PondSource(frame());
    const make = (canvas, fixed, fine = false) => {
      canvas.addEventListener('webglcontextlost', stopGlass, { once: true });
      const l = new GlassLayer({ canvas, source: pond, fixed, theme: themeNow(), reduced, fine });
      layers.push(l);
      return l;
    };
    const under = make(sheetCanvas, true, true), win = make(windowCanvas, true), clouds = make(cloudCanvas, true, true);
    under.add(sheet, { sheet: true, ready: () => sheetOn, clear: heroClear });
    clouds.add(sky, { sheet: true, ready: () => false, role: 2 });
    // the same frosted sheet again, over the page but under the menu bar, from the top of the window to the bar's
    // middle: what scrolls up past the bar goes under glass instead of showing above it
    const navEl = $('.nav');
    clouds.add(sheet, { sheet: true, ready: () => sheetOn, clear: heroClear, band: () => navEl ? navEl.getBoundingClientRect().top + navEl.offsetHeight / 2 : 0 });
    for (const el of $$(FIXED_TILES)) win.add(el, { ready: () => windowTileReady(el), role: el.matches('.nav') ? 0 : 1 });
    // queued behind the garden's own step, so the glass is painted in the same frame as the water
    const { win: w } = pond;
    const loop = (now) => {
      raf = w.requestAnimationFrame(loop);
      for (const l of layers) l.frame(now, mouse);
    };
    raf = w.requestAnimationFrame(loop);
    root.classList.add('glass-on');
    onDialog();
  }
  // clear glass over the top half of the hero, frosted from the middle of the screen down, where the words start
  const hero = $('#top');
  function heroClear() {
    if (!hero) return null;
    const top = hero.getBoundingClientRect().top;
    return [top + innerHeight * 0.36, top + innerHeight * 0.56];
  }
  function stopGlass() {
    try { pond?.win.cancelAnimationFrame(raf); } catch { /* that garden is gone */ }
    for (const l of layers) l.destroy();
    layers = [];
    root.classList.remove('glass-on');
  }
  koi.addEventListener('koi-ready', () => {
    stopGlass();
    koi.classList.add('ready');
    try {
      startGlass();
      frame().contentWindow.addEventListener('keydown', onKey); // keys pressed while the garden has the focus
      if (intro && !stay) impatient(frame().contentWindow);
    } catch (e) {
      stopGlass();
      console.warn('The glass falls back to CSS:', e.message);
    }
    if (intro && !stay) countDown();
    tellTime();
  });

  // --- the sundial reads the garden's own clock
  function tellTime() {
    let e;
    try { e = frame().contentWindow.zen.engine; } catch { e = null; }
    if (!e?.hour) { dial.hidden = true; return; }
    const h = e.hour(), season = e.season() % 4, day = h >= 6 && h < 18;
    // the sun crosses the arc from 6 to 18; the moon takes the night. Whole pixels, like the art
    const f = day ? (h - 6) / 12 : ((h + 6) % 24) / 12, a = Math.PI * (1 - f);
    $('.sd-body', dial).style.transform = `translate(${Math.round(CX + Math.cos(a) * ARC_R)}px, ${Math.round(GY - Math.sin(a) * ARC_R)}px)`;
    dial.dataset.sky = day ? 'day' : 'night';
    dial.dataset.season = season;
    const name = T('garden_season_' + season, SEASON_NAMES[season]);
    const part = !day ? T('garden_night', 'night') : h < 10 ? T('garden_morning', 'morning') : h < 14 ? T('garden_midday', 'midday') : T('garden_afternoon', 'afternoon');
    $('.sd-season span', dial).textContent = name;
    dial.setAttribute('aria-label', `${T('garden_dial', 'The garden')}: ${part}, ${name}`);
    if (dial.hidden) { dial.hidden = false; for (const l of layers) l.dirty = true; }
  }
  setInterval(() => { if (!document.hidden) tellTime(); }, 5000);

  // --- the project dialog is a tile too, over a shade
  function onDialog() {
    const win = layers[1], card = $('.modal-card');
    if (!win) return;
    if (modal.hidden) win.remove(card); else win.add(card, { role: 1 });
    win.scrim = modal.hidden ? 0 : 0.42;
    win.dirty = true;
  }
  new MutationObserver(onDialog).observe(modal, { attributes: true, attributeFilter: ['hidden'] });

  // --- the tiles follow the system's light or dark mode, the sun follows the visitor's clock
  const retint = () => { for (const l of layers) { l.theme = themeNow(); l.dirty = true; } };
  lessClear.addEventListener('change', retint);
  isDark.addEventListener('change', retint);
  // the garden rests while the tab is hidden, so set its clock again on the way back
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && koi.state) koi.setTimeAndSeason({ time_of_day: localHour() }).catch(() => {});
  });

  // --- only the garden
  let keepY = null, hintTimer = 0;
  function watch(on) {
    if (on === watching) return;
    watching = on;
    intro = false;
    if (stay && pointer.isConnected) {
      // from here on it is the normal site, also when this address is reloaded or shared
      pointer.remove();
      const u = new URL(location.href);
      u.searchParams.delete('view');
      history.replaceState(history.state, '', u);
    }
    if (on) keepY = scrollY;
    // a ripple spreads from the corner button: the page goes with it, or comes back inside it
    rippleThen(on);
    for (const el of [$('#nav'), $('#main'), rail, $('#footer'), $('.skip')]) if (el) el.inert = on;
    feed.hidden = render.hidden = !on;
    label(on);
    fold();
    koi.setAttribute('interactive', on);
    koi.setAttribute('fps', on ? 60 : 30);
    // reduced motion brings the garden to rest; choosing to play with it is choosing to see it move
    if (reduced && koi.state) koi.configure({ paused: !on }).catch(() => {});
    clearTimeout(hintTimer);
    const touch = matchMedia('(hover: none)').matches;
    hint.textContent = !on ? '' : touch ? T('garden_hint_touch', 'Tap the water to feed the koi.') : T('garden_hint', 'Click the water to feed the koi. Esc brings the page back.');
    if (on) hintTimer = setTimeout(() => { hint.textContent = ''; }, 7000);
    for (const l of layers) l.dirty = true;
  }
  /** The page and the garden change places in a ripple that spreads from the corner button. Going to the garden,
   *  the page is cut away inside the ring as it grows; coming back, the page shows inside it. The glass draws the
   *  ring (glass.js, ripple) and cuts its own tiles; the page's own elements get a matching clip. */
  let rippleRaf = 0;
  const cut = () => [$('#nav'), $('#main'), rail, $('#footer')].filter(Boolean);
  function masks(x, y, r, inside) {
    for (const el of cut()) {
      if (r === null) { el.style.clipPath = ''; continue; }
      // a clip, not a mask: the browser need not paint a mask as tall as the page every frame
      const b = el.getBoundingClientRect(), cx = (x - b.left).toFixed(1), cy = (y - b.top).toFixed(1), R = r.toFixed(1);
      el.style.clipPath = inside ? `circle(${R}px at ${cx}px ${cy}px)`
        : `path(evenodd, "M-9999 -9999H${Math.ceil(b.width) + 9999}V${Math.ceil(b.height) + 9999}H-9999Z M${(x - b.left - r).toFixed(1)} ${cy}a${R} ${R} 0 1 0 ${(2 * r).toFixed(1)} 0a${R} ${R} 0 1 0 ${(-2 * r).toFixed(1)} 0Z")`;
    }
  }
  function rippleThen(on) {
    const under = layers[0], top = layers[2];
    cancelAnimationFrame(rippleRaf);
    const show = () => {
      sheetOn = !on;
      root.classList.toggle('watching', on);
      if (!on && keepY !== null) scrollTo({ top: keepY, behavior: 'instant' });
      under?.snap(sheet);
      top?.snap(sheet);
    };
    const done = () => {
      masks(0, 0, null);
      for (const l of layers) { l.rip = null; l.dirty = true; }
      // a frame later, so the page's own fade does not run on what the ripple has already done
      requestAnimationFrame(() => { passing = false; root.classList.remove('passing'); });
    };
    if (!top || reduced) { done(); show(); return; }
    const b = toggle.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const far = Math.max(Math.hypot(x, y), Math.hypot(innerWidth - x, y), Math.hypot(x, innerHeight - y), Math.hypot(innerWidth - x, innerHeight - y));
    const T = 2100, H = innerWidth < 700 ? 13 : 20, w0 = 34 + far * 0.022;
    passing = true;
    root.classList.add('passing');
    if (!on) show(); // coming back: the page is there from the start, inside a ring that is still nothing
    const t0 = performance.now();
    const step = (now) => {
      const e = Math.min(1, (now - t0) / T);
      // fast off the drop, slowing as it spreads, like a ring on water; it settles as it goes
      const r = (far + w0 * 3.4) * (1 - Math.pow(1 - e, 1.7)) + 1;
      const h = H * (1 - 0.55 * e) * (1 - Math.pow(Math.max(0, e - 0.7) / 0.3, 2)) * Math.min(1, e * 12);
      const rip = { x, y, r, h, dir: on ? 1 : -1 };
      for (const l of layers) { l.rip = rip; l.dirty = true; }
      masks(x, y, r, !on);
      if (e < 1) rippleRaf = requestAnimationFrame(step);
      else { if (on) show(); done(); }
    };
    rippleRaf = requestAnimationFrame(step);
  }
  function onToggle() { watch(!watching); toggle.focus({ preventScroll: true }); }
  function onKey(e) { if (e.key === 'Escape' && watching) { e.preventDefault(); onToggle(); } }
  toggle.addEventListener('click', onToggle);
  // --- the garden in pixels or in letters; the button names the other one
  function showStyle(ascii) {
    render.dataset.ascii = ascii;
    render.textContent = ascii ? T('garden_pixels', 'Pixel art') : T('garden_ascii', 'ASCII');
    render.title = ascii ? T('garden_pixels_title', 'Draw the garden in pixels') : T('garden_ascii_title', 'Draw the garden in letters');
    if (pond && pond.ascii !== ascii) { pond.ascii = ascii; for (const l of layers) l.dirty = true; }
  }
  render.addEventListener('click', () => {
    const ascii = render.dataset.ascii !== 'true';
    koi.configure({ render_style: ascii ? 'ascii' : 'pixel' }).then(() => showStyle(ascii), () => render.remove()); // without WebGL2 there are no letters
  });
  feed.addEventListener('click', () => koi.feed({ pellet_count: 8, or_any: true }).catch(() => {}));
  addEventListener('keydown', onKey);

  // --- the garden comes first: the page arrives after a few seconds, or as soon as someone reaches for it
  function arrive() {
    if (!intro) return;
    root.classList.add('arriving');
    setTimeout(() => root.classList.remove('arriving'), 1600);
    watch(false);
  }
  function countDown() {
    if (document.hidden) document.addEventListener('visibilitychange', countDown, { once: true });
    else setTimeout(arrive, introSeconds * 1000);
  }
  // a key on the corner button is that button's own business
  const reach = (e) => { if (!e.target?.closest?.('.dock')) arrive(); };
  function impatient(w) { for (const type of ['wheel', 'touchmove', 'keydown']) w.addEventListener(type, reach, { passive: true }); }
  if (intro) {
    if (!stay) impatient(window);
    setTimeout(() => { if (!koi.state) arrive(); }, 8000); // a garden that does not come must not hold the page back
  }

  // --- the pointer stirs the water under the page, and a click between the tiles feeds the fish
  const touch = (type, x, y) => { if (pond) pond.pond.dispatchEvent(new pond.win.PointerEvent(type, { clientX: x, clientY: y, button: 0 })); };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse = { x: e.clientX, y: e.clientY };
    if (!reduced && !watching) touch('pointermove', mouse.x, mouse.y);
  }, { passive: true });
  root.addEventListener('pointerleave', () => { mouse = null; touch('pointerleave', 0, 0); });
  addEventListener('click', (e) => {
    if (watching || reduced || !modal.hidden || e.target.closest?.('.tile, a, button, .modal, .dock, koi-sanctuary')) return;
    touch('pointerdown', e.clientX, e.clientY);
  });

  // setShape is for app.js; the garden itself is for anyone curious in the console
  return { setShape: (name) => railDiagram?.setShape(name), koi, watch };
}
