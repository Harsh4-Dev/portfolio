// <koi-sanctuary>: the garden as one HTML element, or as a living background for a whole page.
//
// As an element:
//   <script src="embed/koi-sanctuary.js"></script>
//   <koi-sanctuary seed="moss-gate" season="autumn"></koi-sanctuary>
//
// As a background, in one line (index.html sits in the same folder as this script):
//   <script src="koi/koi-sanctuary.js" data-background data-scene="seed=moss-gate&season=2" data-dim="0.35"></script>
//
// The garden runs in an iframe, so its styles and WebAssembly never touch your page. Methods
// return promises; "koi-ready", "koi-state" and "koi-event" fire on the element.
(() => {
  const script = document.currentScript ?? document.querySelector('script[src*="koi-sanctuary.js"]');
  const here = script?.src;
  // in this project the script lives in embed/, in yours beside index.html
  const HOME = here ? new URL(/\/embed\/[^/]*$/.test(new URL(here).pathname) ? "../index.html" : "index.html", here).href : "index.html";
  const WAIT = 15000;
  const SEASONS = ["spring", "summer", "autumn", "winter"];

  class KoiSanctuary extends HTMLElement {
    static observedAttributes = ["seed", "season", "scene", "hud", "interactive", "nametags", "fps", "dim", "src"];
    #frame = null;
    #veil = null;
    #ready = null;
    #open = null;
    #calls = new Map();
    #next = 1;
    /** The last state the garden reported, or null. */
    state = null;

    constructor() {
      super();
      this.attachShadow({ mode: "open" }).innerHTML = `<style>
        :host { display: block; position: relative; aspect-ratio: 16 / 9; overflow: hidden; background: #0a1626; }
        :host([hidden]) { display: none; }
        :host([background]) { position: fixed; inset: 0; z-index: -1; aspect-ratio: auto; }
        :host([background]:not([interactive="true"])) { pointer-events: none; }
        iframe { display: block; width: 100%; height: 100%; border: 0; }
        div { position: absolute; inset: 0; pointer-events: none; background: var(--koi-veil, #0a1626); }
      </style>`;
      this.#wait();
    }
    #wait() {
      this.#ready = new Promise((done) => { this.#open = done; });
    }
    #flag(name, or = true) {
      const v = this.getAttribute(name);
      return v === null ? or : !/^(false|0|off|no)$/i.test(v);
    }
    get #quiet() { return this.hasAttribute("background"); }

    connectedCallback() {
      addEventListener("message", this.#hear);
      const url = new URL(this.getAttribute("src") || HOME, location.href);
      const q = url.searchParams;
      const scene = this.getAttribute("scene");
      if (scene) {
        const s = new URLSearchParams(scene.slice(scene.indexOf("#") + 1));
        if (this.getAttribute("seed")) s.set("seed", this.getAttribute("seed"));
        const season = SEASONS.indexOf(this.getAttribute("season"));
        if (season >= 0) s.set("season", season);
        url.hash = s;
      }
      for (const k of ["seed", "season", "bridge", "fps"]) if (this.getAttribute(k)) q.set(k, this.getAttribute(k));
      if (this.#quiet) q.set("mode", "background");
      q.set("hud", this.getAttribute("hud") || "hidden");
      q.set("interactive", this.#flag("interactive", !this.#quiet));
      q.set("nametags", this.#flag("nametags"));
      // the garden then listens to this site and no other
      if (location.origin !== "null" && location.protocol !== "file:") q.set("origin", location.origin);
      const f = (this.#frame = document.createElement("iframe"));
      f.title = this.getAttribute("title") || "Koi Sanctuary";
      if (this.#quiet) { this.setAttribute("aria-hidden", "true"); f.tabIndex = -1; }
      f.src = url.href;
      this.#veil = document.createElement("div");
      this.#dim();
      this.shadowRoot.append(f, this.#veil);
    }
    disconnectedCallback() {
      removeEventListener("message", this.#hear);
      this.#frame?.remove();
      this.#veil?.remove();
      this.#frame = null;
      for (const c of this.#calls.values()) { clearTimeout(c.timer); c.no(new Error("The garden was removed from the page.")); }
      this.#calls.clear();
      this.#wait();
    }
    #dim() {
      this.#veil.style.opacity = Math.min(1, Math.max(0, +this.getAttribute("dim") || 0));
    }
    attributeChangedCallback(name, before, now) {
      if (before === now || !this.#frame) return;
      const quiet = (p) => p.catch((e) => console.warn("koi-sanctuary:", e.message));
      if (name === "src") { this.disconnectedCallback(); this.connectedCallback(); }
      else if (name === "dim") this.#dim();
      else if (name === "seed" && now) quiet(this.setSeed(now));
      else if (name === "scene" && now) quiet(this.loadScene(now));
      else if (name === "season" && now) quiet(this.setTimeAndSeason({ season: now }));
      else if (name === "fps") quiet(this.configure({ max_fps: +now || 0 }));
      else if (name === "nametags") quiet(this.configure({ show_nametags: this.#flag(name) }));
      else if (name === "hud" || name === "interactive") quiet(this.command("setView", { hud: this.getAttribute("hud") || "hidden", interactive: this.#flag("interactive", !this.#quiet) }));
    }

    #hear = (e) => {
      const m = e.data;
      if (!this.#frame || e.source !== this.#frame.contentWindow || m === null || typeof m !== "object") return;
      const tell = (name, detail) => this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
      if (m.type === "KOI_READY") { this.state = m.state; this.#open(); tell("koi-ready", m.state); }
      else if (m.type === "KOI_STATE") { this.state = m.state; tell("koi-state", m.state); }
      else if (m.type === "KOI_EVENT") tell("koi-event", { event: m.event, ...m.detail });
      else if (m.type === "KOI_RESULT" && this.#calls.has(m.id)) {
        const c = this.#calls.get(m.id);
        this.#calls.delete(m.id);
        clearTimeout(c.timer);
        if (m.ok) c.yes(m.result); else c.no(new Error(m.error));
      }
    };

    /** Send any action of the postMessage protocol. Waits for the garden to finish loading. */
    async command(action, payload = {}) {
      await this.#ready;
      const id = `c${this.#next++}`;
      return new Promise((yes, no) => {
        const timer = setTimeout(() => { this.#calls.delete(id); no(new Error(`The garden did not answer "${action}".`)); }, WAIT);
        this.#calls.set(id, { yes, no, timer });
        this.#frame.contentWindow.postMessage({ type: "KOI_CMD", id, action, payload }, "*");
      });
    }
    getState() { return this.command("getState"); }
    listControls() { return this.command("listControls"); }
    configure(settings) { return this.command("configure", settings); }
    feed(options = {}) { return this.command("feedFish", options); }
    adjustParameter(parameter, change = {}) { return this.command("adjustParameter", { ...change, parameter }); }
    setSeed(seed) { return this.command("setSeed", { seed }); }
    randomize(parts = ["everything"]) { return this.command("randomize", { parts: [parts].flat() }); }
    setTimeAndSeason(options) { return this.command("setTimeAndSeason", options); }
    spawnKoi(options = {}) { return this.command("spawnKoi", options); }
    removeKoi(target) { return this.command("removeKoi", { target }); }
    mutateSchool() { return this.command("mutateSchool"); }
    triggerEvent(options) { return this.command("triggerEvent", typeof options === "string" ? { type: options } : options); }
    getScene() { return this.command("exportScene").then((s) => s.scene); }
    loadScene(scene) { return this.command("loadScene", { scene }); }
  }
  if (!customElements.get("koi-sanctuary")) customElements.define("koi-sanctuary", KoiSanctuary);

  if (script && "background" in script.dataset) {
    const pond = document.createElement("koi-sanctuary");
    for (const [k, v] of Object.entries(script.dataset)) pond.setAttribute(k, v);
    const add = () => document.body.prepend(pond);
    if (document.body) add(); else addEventListener("DOMContentLoaded", add, { once: true });
  }
})();
