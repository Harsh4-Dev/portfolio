/*
 * glass.js — liquid glass that really refracts the koi garden (garden theme).
 *
 * CSS `backdrop-filter: url(#displace)` bends what is behind a tile in Chromium only. Here the bending
 * is done in a small WebGL2 shader instead, so it looks the same in Chrome, Safari and Firefox:
 *
 *   PondSource  listens to the garden's own draw call. The garden hands its finished picture (about
 *               640 x 360 art pixels) to WebGL once per frame; the same bytes are passed on to the glass.
 *               Nothing is read back from the GPU and the files in site/koi/ stay untouched.
 *   GlassLayer  one transparent canvas under the text. For every tile in view it draws a rounded slab:
 *               a curved rim that bends the garden by Snell's law with a little colour fringe, a frosted
 *               middle, a lit edge. The middle has a brightness limit per theme, so text contrast holds
 *               over snow at noon and over a night pond alike.
 *
 * Tiles scroll with the page. The browser scrolls the page on another thread, so a fixed canvas would
 * trail behind the text; the canvas of the page layer therefore sits in the document and is moved along.
 */

// the garden's micro-ASCII letters (site/koi/index.html), 5 x 5 dots each, lightest to heaviest and then edge strokes
const GLYPHS = [
  '..... ..... ..... ..... .....', '..... ..... ..#.. ..... .....', '..... ..#.. ..... ..#.. .....', '..... ..... .###. ..... .....',
  '..... .###. ..... .###. .....', '..#.. ..#.. ##### ..#.. ..#..', '#.#.# .###. ##### .###. #.#.#', '.#.#. ##### .#.#. ##### .#.#.',
  '##..# ##.#. ..#.. .#.## #..##', '.###. #.### #.### #.... .####',
  '..#.. ..#.. ..#.. ..#.. ..#..', '..... ..... ##### ..... .....', '....# ...#. ..#.. .#... #....', '#.... .#... ..#.. ...#. ....#',
].map((g) => [...g.replaceAll(' ', '')].reduce((n, c, i) => n | (c === '#' ? 1 << i : 0), 0));

const VERT = `#version 300 es
uniform vec4 uRect;   // centre and half size of the tile, CSS px from the canvas corner
uniform vec2 uView;   // canvas size, CSS px
out vec2 p;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  p = c * (uRect.zw + 2.);
  vec2 s = (uRect.xy + p) / uView * 2. - 1.;
  gl_Position = vec4(s.x, -s.y, 0., 1.);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
in vec2 p;
out vec4 o;
uniform vec4 uRect;
uniform vec2 uOrigin;     // centre of the tile in the window, CSS px
uniform vec4 uPond;       // left, top, CSS px per art pixel, device px per art pixel
uniform vec2 uArt;        // art pixels
uniform sampler2D uSharp, uSoft;
uniform ivec3 uAscii;     // on, device px per art pixel, device px per dot of a letter
uniform int uGlyphs[14];
uniform float uRadius, uBezel, uThick, uAlpha, uDpr, uFrost, uTint, uLimit, uDark, uWob, uTime, uHover;
uniform vec2 uPointer, uLight;
uniform vec3 uColor;
uniform vec4 uRip;          // the ripple: its centre in the window (CSS px), radius, height; radius 0 when there is none
uniform float uRipDir;      // 1: the garden is inside the ring (the page goes), -1: outside it (the page comes)
uniform int uRole;          // 0: part of the page, cut by the ripple; 1: stays through it (the corner buttons); 2: draws it
uniform vec2 uClear;        // window y where the sheet starts to frost, and where it is fully frosted

const vec3 LUM = vec3(.2126, .7152, .0722);
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 unlin(vec3 c) { return pow(max(c, 0.), vec3(1. / 2.2)); }

float box(vec2 q) {
  vec2 d = abs(q) - uRect.zw + uRadius;
  return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - uRadius;
}
vec2 outward(vec2 q) {
  vec2 d = abs(q) - uRect.zw + uRadius;
  vec2 g = d.x > 0. && d.y > 0. ? normalize(d) : d.x > d.y ? vec2(1, 0) : vec2(0, 1);
  return g * vec2(q.x < 0. ? -1. : 1., q.y < 0. ? -1. : 1.);
}
vec2 toArt(vec2 q) { return (uOrigin + q - uPond.xy) / uPond.z; }
// the garden's own ASCII shader once more, so the rim bends letters when the garden is drawn in letters
vec3 texel(ivec2 q) { return texelFetch(uSharp, clamp(q / uAscii.y, ivec2(0), ivec2(uArt) - 1), 0).rgb; }
float luma(ivec2 q) { return dot(texel(q), vec3(.3, .59, .11)); }
vec3 letters(vec2 q) {
  ivec2 at = max(ivec2(toArt(q) * float(uAscii.y)), ivec2(0));
  int n = 6 * uAscii.z;
  ivec2 cell = at / n * n, i = (at - cell) / uAscii.z;
  float a = luma(cell + n / 4), b = luma(cell + ivec2(n * 3 / 4, n / 4)), d = luma(cell + ivec2(n / 4, n * 3 / 4)), e = luma(cell + n * 3 / 4);
  float gx = (b + e) - (a + d), gy = (d + e) - (a + b);
  int g = int(clamp(pow((a + b + d + e) * .25, .8) * 11., 0., 9.));
  if (abs(gx) + abs(gy) > .34) g = abs(gx) > 2. * abs(gy) ? 10 : abs(gy) > 2. * abs(gx) ? 11 : gx * gy > 0. ? 12 : 13;
  bool ink = i.x < 5 && i.y < 5 && ((uGlyphs[g] >> (i.y * 5 + i.x)) & 1) == 1;
  vec3 c = texel(at);
  return ink ? c * 1.14 + .03 : c * .8;
}
// crisp art pixels with one device pixel of smoothing between them
vec3 sharp(vec2 q) {
  if (uAscii.x == 1) return letters(q);
  vec2 t = toArt(q), f = fract(t), k = vec2(max(uPond.w, 1.));
  t = floor(t) + clamp(f * k, 0., .5) + clamp((f - 1.) * k + .5, 0., .5);
  return texture(uSharp, t / uArt).rgb;
}
vec3 soft(vec2 q) { return texture(uSoft, toArt(q) / uArt).rgb; }

// the ripple that carries the page away or brings it back: a swell of glass spreads from the corner button like a
// drop on the pond, the garden seen through it bent the way the glass bends under the pointer, and a train of
// smaller ripples follows it on the garden's side. x is the distance from its front, positive on the garden's side
float wave(float x, float w0) {
  float swell = exp(-x * x / (w0 * w0));
  // two or three broad ripples after it, each lower than the last
  float train = sin(x * .085 - 1.1) * exp(-max(x, 0.) / 95.) * smoothstep(w0 * .2, w0 * 2.2, x) * .42;
  float shallow = .18 * exp(-(x + w0 * 1.4) * (x + w0 * 1.4) / (w0 * w0 * .5)); // a low lip ahead of the swell
  return swell + train - shallow;
}
vec4 ripple(vec2 p, vec2 w, float r, float x) {
  float w0 = 34. + uRip.z * .022, A = uRip.w, far = 520.;
  if (x < -w0 * 3.2 || x > far) return vec4(0);
  float h = A * wave(x, w0);
  float slope = A * (wave(x + .75, w0) - wave(x - .75, w0)) / 1.5;
  vec2 into = (uRip.xy - w) / max(r, 1.) * uRipDir;   // the way into the garden's side
  vec2 tilt = -into * slope;                           // the water's surface leans against its slope
  vec2 off = tilt * 46. - into * h * .5;               // a lens: what is under the slope is pulled along it
  float fr = .05 + .05 * smoothstep(0., .6, abs(slope));
  vec3 c = vec3(sharp(p + off * (1. - fr)).r, sharp(p + off).g, sharp(p + off * (1. + fr)).b);
  // light on the faces turned to it, shade on the others, a soft glint along the crest
  float lean = clamp(length(tilt) * 2.2, 0., 1.);
  float facing = dot(normalize(tilt + 1e-5), uLight) * lean;
  c += max(facing, 0.) * .26 + exp(-x * x / (w0 * w0 * .05)) * .06 * A / 16.;
  c *= 1. - max(-facing, 0.) * .3;
  c = mix(c, c * vec3(.92, .98, 1.02), smoothstep(0., w0, x) * .3); // the water behind the swell is a little cooler
  // solid from just before the swell into the garden side, where it fades out as the ripples die away
  float al = smoothstep(-w0 * 2.1, -w0 * 1.1, x) * (1. - smoothstep(far * .55, far, x));
  // on the page's side the swell casts a soft shadow onto the glass ahead of it
  float sh = exp(-(x + w0 * 2.2) * (x + w0 * 2.2) / (w0 * w0 * 1.2)) * .22 * min(A / 10., 1.);
  return vec4(clamp(c, 0., 1.) * al, al + sh * (1. - al));
}

void main() {
  float d = -box(p);
  float cover = clamp(d * uDpr + .5, 0., 1.);
  if (cover <= 0.) discard;
  float keep = 1.;
  if (uRip.z > 0.) {
    vec2 w = uOrigin + p;
    float r = length(w - uRip.xy), x = (uRip.z - r) * uRipDir;
    if (uRole == 2) { o = ripple(p, w, r, x) * cover; return; }
    if (uRole == 0) { keep = clamp(.5 - x, 0., 1.); if (keep <= 0.) discard; }
  }
  if (uAlpha <= 0.) discard;
  vec2 n = outward(p);
  float t = clamp(d / uBezel, 0., 1.), u = 1. - t;

  // a convex rim (squircle profile), light entering glass of index 1.5
  float u4 = u * u * u * u;
  float height = sqrt(sqrt(max(1. - u4, 0.)));
  float slope = u * u * u / max(pow(max(1. - u4, 1e-4), .75), 1e-3);
  float a = atan(slope), b = asin(sin(a) / 1.5);
  float bend = tan(a - b) * (uThick + height * uBezel * .6);
  // outwards, so the rim squeezes a wider strip of the garden together instead of smearing a thin one
  vec2 off = n * bend;

  // the glass swells under the pointer, and shivers a little when the page is thrown
  vec2 toP = p - uPointer;
  float near = uHover * exp(-dot(toP, toP) / 9000.);
  off -= toP * near * .34;
  off += vec2(sin(p.y * .045 + uTime * 7.), cos(p.x * .038 + uTime * 6.)) * uWob * 7.;

  float fringe = .05 + .06 * u;
  vec3 frosted = soft(p + off);
  float inner = smoothstep(.42, 1., t);
  // over the top of the hero the sheet is clear glass, so the pond shows; it frosts where the reading starts
  float veil = smoothstep(uClear.x, uClear.y, uOrigin.y + p.y);
  inner *= veil;
  float k = inner * uFrost * (1. - .45 * near);
  // where the glass is fully frosted the sharp picture would not show: skip its three reads
  vec3 clear = k > .999 ? frosted : vec3(sharp(p + off * (1. - fringe)).r, sharp(p + off).g, sharp(p + off * (1. + fringe)).b);
  vec3 c = mix(clear, frosted, k);
  c = max(mix(vec3(dot(c, LUM)), c, 1. + (uDark > .5 ? .3 : .75) * veil), 0.);
  c = mix(c, uColor, uTint * inner);

  // the brightness limit that keeps text readable; it only applies inside the rim, where text is
  vec3 l = lin(clamp(c, 0., 1.));
  float y = max(dot(l, LUM), 1e-4);
  vec3 held = uDark > .5
    ? l * (uLimit * (1. - exp(-y / uLimit)) / y)
    : mix(l, vec3(1), max(0., (uLimit + (1. - uLimit) * .85 * y - y) / max(1. - y, 1e-3)));
  l = mix(l, held, (uDark > .5 ? smoothstep(.3, .95, t) : .22 + .78 * smoothstep(.1, .95, t)) * veil);
  c = unlin(l);

  // lit edge: bright towards the light, a fainter one where it leaves the glass
  float facing = dot(n, uLight);
  float line = exp(-max(d - .4, 0.) * 1.15);
  float glow = u * u * u;
  float lit = pow(max(facing, 0.), 1.6) + .55 * pow(max(-facing, 0.), 2.4);
  c += line * (.2 + .75 * lit) + glow * (.05 + .16 * lit) + near * .05;
  c *= 1. - glow * .14 * max(-facing, 0.);

  float al = cover * uAlpha;
  vec3 pm = clamp(c, 0., 1.) * al;
  o = vec4(pm, al) * keep;
}`;

const FULL = `#version 300 es
out vec2 v;
void main() { v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(v * 2. - 1., 0, 1); }`;
const BLUR = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D uTex; uniform vec2 uStep;
void main() {
  vec3 c = texture(uTex, v).rgb * .1964;
  c += (texture(uTex, v + uStep * 1.411).rgb + texture(uTex, v - uStep * 1.411).rgb) * .2969;
  c += (texture(uTex, v + uStep * 3.294).rgb + texture(uTex, v - uStep * 3.294).rgb) * .0945;
  c += (texture(uTex, v + uStep * 5.176).rgb + texture(uTex, v - uStep * 5.176).rgb) * .0104;
  o = vec4(c, 1);
}`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Passes every finished picture of the garden on, straight from its draw call. */
export class PondSource {
  constructor(frame) {
    this.win = frame.contentWindow; // same origin, or this throws and the CSS glass stays
    this.pond = this.win.document.getElementById('pond');
    this.listeners = new Set();
    this.drew = false;
    this.ascii = false; // set by garden.js when the garden draws itself in letters
    const gl = this.pond.getContext('webgl2');
    if (gl) {
      const upload = gl.texSubImage2D;
      gl.texSubImage2D = (...a) => {
        upload.apply(gl, a);
        if (a.length === 9 && a[8]?.BYTES_PER_ELEMENT === 1) this.tell(a[4], a[5], a[8]);
      };
    } else {
      const ctx = this.pond.getContext('2d'), put = ctx.putImageData;
      ctx.putImageData = (im, ...a) => { put.call(ctx, im, ...a); this.tell(im.width, im.height, new Uint8Array(im.data.buffer)); };
    }
  }
  tell(w, h, bytes) {
    this.w = w; this.h = h; this.drew = true;
    for (const f of this.listeners) f(w, h, bytes);
  }
  /** Where the art sits in the window, in CSS px. */
  place() {
    const s = this.pond.style;
    return { left: parseFloat(s.left) || 0, top: parseFloat(s.top) || 0, scale: (parseFloat(s.width) || innerWidth) / this.w };
  }
}

export class GlassLayer {
  /** @param {{canvas:HTMLCanvasElement, source:PondSource, fixed:boolean, theme:object, reduced:boolean}} o */
  /** fine: a lighter frost (half-size blur), for the window-sized sheet the whole page sits on */
  constructor({ canvas, source, fixed, theme, reduced, fine = false }) {
    Object.assign(this, { canvas, source, fixed, theme, reduced, fine });
    this.tiles = new Map();
    this.margin = fixed ? 0 : 160; // spare glass above and below the window, for fast scrolling
    this.dirty = true;
    this.scrim = 0;
    this.rip = null; // set from outside while the page and the garden change places: { x, y, r, h, dir }
    this.lastY = scrollY;
    this.speed = 0;
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' }));
    if (!gl) throw new Error('WebGL2 is not available');
    this.glass = this.program(VERT, FRAG);
    this.blur = this.program(FULL, BLUR);
    gl.bindVertexArray(gl.createVertexArray());
    this.art = this.texture();
    this.soft = [0, 1].map(() => { const t = this.texture(); return { t, f: gl.createFramebuffer() }; });
    gl.enable(gl.BLEND);
    this.receive = (w, h, bytes) => this.upload(w, h, bytes);
    source.listeners.add(this.receive);
    this.sizes = new ResizeObserver((es) => { for (const e of es) Object.assign(this.tiles.get(e.target) ?? {}, this.shape(e.target)); this.dirty = true; });
    this.seen = new IntersectionObserver((es) => es.forEach((e) => { const t = this.tiles.get(e.target); if (t) t.seen = e.isIntersecting; this.dirty = true; }), { rootMargin: '300px 0px' });
  }

  program(vs, fs) {
    const { gl } = this, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(p, i);
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }
  texture() {
    const { gl } = this, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.MIRRORED_REPEAT);
    return t;
  }

  /** A new picture from the garden: keep it, and a blurred quarter-size copy for the frosted middle. */
  upload(w, h, bytes) {
    const { gl } = this;
    if (gl.isContextLost()) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.art);
    if (w !== this.w || h !== this.h) {
      [this.w, this.h] = [w, h];
      const div = this.fine ? 2 : 4;
      [this.sw, this.sh] = [Math.ceil(w / div), Math.ceil(h / div)];
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const { t, f } of this.soft) {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.sw, this.sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      }
      gl.bindTexture(gl.TEXTURE_2D, this.art);
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.disable(gl.BLEND);
    gl.useProgram(this.blur.p);
    gl.uniform1i(this.blur.u.uTex, 0);
    gl.viewport(0, 0, this.sw, this.sh);
    const pass = (from, to, x, y) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.uniform2f(this.blur.u.uStep, x / this.sw, y / this.sh);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const [a, b] = this.fine ? [.55, .9] : [.7, 1.2];
    pass(this.art, this.soft[0], a, 0);
    pass(this.soft[0].t, this.soft[1], 0, a);
    pass(this.soft[1].t, this.soft[0], b, 0);
    pass(this.soft[0].t, this.soft[1], 0, b);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.BLEND);
    this.dirty = true;
  }

  /** sheet: a tile as big as the window, whose lens follows the pointer anywhere.
   *  clear: for a sheet, () => [y0, y1] in window px: clear glass above y0, frosted below y1 */
  /** band: () => px, draw only the top that many pixels of the tile (the strip over the menu bar) */
  add(el, { ready = () => true, sheet = false, clear = null, band = null, role = 0 } = {}) {
    if (this.tiles.has(el)) return;
    this.tiles.set(el, { ready, sheet, clear, band, role, ...this.shape(el, sheet), seen: this.fixed, alpha: 0, x: this.reduced ? 1 : 1.9, v: 0, hover: 0, over: false, px: 0, py: 0 });
    if (!this.fixed) this.seen.observe(el);
    this.sizes.observe(el);
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.tiles.get(el).over = true; });
    el.addEventListener('pointerleave', () => { const t = this.tiles.get(el); if (t) t.over = false; });
    el.addEventListener('pointerdown', () => { const t = this.tiles.get(el); if (t && !this.reduced) t.v += 5; });
  }
  /** Jump straight to shown or hidden, out of sight under the ripple. */
  snap(el) {
    const t = this.tiles.get(el);
    if (t) { t.alpha = t.ready(el) ? 1 : 0; this.dirty = true; }
  }
  remove(el) {
    this.tiles.delete(el);
    this.seen.unobserve(el);
    this.sizes.unobserve(el);
    this.dirty = true;
  }
  /** Corner radius, and how wide the bent rim may get: never wider than the padding, so text stays off it. */
  shape(el, sheet = this.tiles.get(el)?.sheet) {
    if (sheet) return { radius: 0, rim: innerWidth < 700 ? 12 : 22 }; // the page text keeps clear of the rim
    const cs = getComputedStyle(el), px = (v) => parseFloat(v) || 0;
    const radius = px(cs.borderTopLeftRadius);
    // a narrow rim: a wide one bends so much busy pixel art into it that the edge looks ragged
    return { radius, rim: Math.min(radius * 1.15, 14, Math.max(10, Math.min(px(cs.paddingTop), px(cs.paddingLeft)) * 1.05)) };
  }

  resize() {
    const W = document.documentElement.clientWidth, H = innerHeight + this.margin * 2;
    const dpr = clamp(devicePixelRatio || 1, 1, 1.5);
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
      Object.assign(this.canvas.style, { width: W + 'px', height: H + 'px' });
      this.dirty = true;
    }
    Object.assign(this, { W, H, dpr });
  }

  /** One step. Cheap when nothing changed. `mouse` is in window px. */
  frame(now, mouse) {
    const { gl } = this;
    if (!this.w || gl.isContextLost()) return;
    const dt = clamp((now - (this.then ?? now)) / 1000, 0, .05);
    this.then = now;
    this.resize();
    const y = scrollY;
    if (y !== this.lastY) this.dirty = true;
    const v = this.fixed || this.reduced || !dt ? 0 : clamp((y - this.lastY) / dt / 5200, -1, 1);
    this.speed += (Math.abs(v) - this.speed) * Math.min(1, dt * (Math.abs(v) > this.speed ? 10 : 4));
    if (this.speed < .004) this.speed = 0;
    this.lastY = y;

    let moving = this.speed > 0 || !!this.rip || this.rippled;
    this.rippled = !!this.rip;
    for (const [el, t] of this.tiles) {
      if (!t.seen) continue;
      if (t.sheet) t.over = !!mouse && !this.reduced;
      // a soft spring: tiles condense with too much bend and settle, hover leans into them
      const want = t.ready(el) ? 1 : 0;
      t.alpha += (want - t.alpha) * (this.reduced ? 1 : Math.min(1, dt * 7));
      if (Math.abs(want - t.alpha) < .005) t.alpha = want; else moving = true;
      const rest = t.over && !this.reduced ? 1.3 : 1;
      if (want || t.alpha) {
        t.v += ((rest - t.x) * 120 - t.v * 11) * dt;
        t.x += t.v * dt;
        if (Math.abs(rest - t.x) + Math.abs(t.v) < .004) { t.x = rest; t.v = 0; } else moving = true;
      }
      const h = t.over && !this.reduced ? 1 : 0;
      t.hover += (h - t.hover) * Math.min(1, dt * 6);
      if (Math.abs(h - t.hover) > .01) moving = true; else t.hover = h;
      if (t.over) moving = true;
    }
    if (!this.dirty && !moving) return;
    this.dirty = false;

    if (!this.fixed) this.canvas.style.transform = `translate3d(0, ${y - this.margin}px, 0)`;
    const { left, top, scale } = this.source.place();
    const th = this.theme, G = this.glass;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, this.scrim);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(G.p);
    const u = G.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.art); gl.uniform1i(u.uSharp, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.soft[1].t); gl.uniform1i(u.uSoft, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(u.uView, this.W, this.H);
    gl.uniform4f(u.uPond, left, top, scale, scale * this.dpr);
    gl.uniform2f(u.uArt, this.w, this.h);
    gl.uniform1f(u.uDpr, this.dpr);
    gl.uniform3i(u.uAscii, this.source.ascii ? 1 : 0, Math.max(1, Math.round(this.source.pond.width / this.w)), Math.max(1, Math.round(this.source.win.devicePixelRatio || 1)));
    gl.uniform1iv(u['uGlyphs[0]'], GLYPHS);
    gl.uniform3fv(u.uColor, th.color);
    const rip = this.rip;
    gl.uniform4f(u.uRip, rip?.x ?? 0, rip?.y ?? 0, rip ? Math.max(rip.r, .01) : 0, rip?.h ?? 0);
    gl.uniform1f(u.uRipDir, rip?.dir ?? 1);
    gl.uniform1f(u.uTint, th.tint);
    gl.uniform1f(u.uLimit, th.limit);
    gl.uniform1f(u.uDark, th.dark ? 1 : 0);
    gl.uniform1f(u.uFrost, th.frost);
    gl.uniform1f(u.uWob, this.speed);
    gl.uniform1f(u.uTime, now / 1000 % 1000);
    // the light comes from the upper left and turns a little with the pointer
    const turn = mouse ? (mouse.x / this.W - .5) * .7 : 0;
    gl.uniform2f(u.uLight, Math.sin(-.75 + turn), -Math.cos(-.75 + turn));

    for (const [el, t] of this.tiles) {
      if (!t.seen || (t.alpha <= 0 && !(t.role === 2 && rip))) continue;
      gl.uniform1i(u.uRole, t.role);
      const [c0, c1] = t.clear?.() ?? [-1e6, -1e6 + 1];
      gl.uniform2f(u.uClear, c0, Math.max(c1, c0 + 1));
      const r = el.getBoundingClientRect();
      if (r.bottom < -this.margin || r.top > innerHeight + this.margin || !r.width) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, half = Math.min(r.width, r.height) / 2;
      const radius = Math.min(t.radius, half);
      const bezel = Math.min(t.rim, half * .8);
      gl.uniform4f(u.uRect, cx, cy + this.margin, r.width / 2, r.height / 2);
      gl.uniform2f(u.uOrigin, cx, cy);
      gl.uniform1f(u.uRadius, radius);
      gl.uniform1f(u.uBezel, bezel);
      gl.uniform1f(u.uThick, bezel * 1.15 * t.x);
      gl.uniform1f(u.uAlpha, t.alpha);
      if (mouse && t.over) { t.px = mouse.x - cx; t.py = mouse.y - cy; }
      gl.uniform2f(u.uPointer, t.px, t.py);
      gl.uniform1f(u.uHover, t.hover);
      const b = t.band ? Math.round(t.band() * this.dpr) : 0;
      if (t.band && !b) continue;
      if (b) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, this.canvas.height - b, this.canvas.width, b); }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (b) gl.disable(gl.SCISSOR_TEST);
    }
  }

  destroy() {
    this.source.listeners.delete(this.receive);
    this.sizes.disconnect();
    this.seen.disconnect();
    this.tiles.clear();
  }
}
