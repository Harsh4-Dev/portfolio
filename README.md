# ML Portfolio — liquid glass over a living koi garden

<a href="https://harsh4-dev.github.io/portfolio/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="preview/garden-night.gif">
    <img src="preview/garden-day.gif" alt="A pixel-art koi garden, the living background of the portfolio" width="100%">
  </picture>
</a>

A static portfolio / CV site for GitHub Pages. **All content lives in one Excel file**
(`content.xlsx`); the page adapts to whatever you put in it.

The content sits on glass tiles over a pixel-art koi pond that is new on every page load and keeps the
visitor's own time of day. As you scroll, the side rail walks through ML history and draws each
architecture in pixels — McCulloch–Pitts neuron (1943), Rosenblatt's Mark I Perceptron (1958), a
backprop MLP (1986), LeNet-5 (1998), AlexNet's two-GPU split (2012), the Transformer (2017) — and
finally your own constellation. Each era carries a one-line historical insight, editable in the workbook.

```
ml-portfolio/
├── content.xlsx            ← THE thing you edit (one sheet per section, one row per item)
├── studio.py               ← local preview + dashboard + "Publish to GitHub" button
├── tools/
│   ├── build_content.py    ← content.xlsx -> site/content.json (stdlib only, used by CI too)
│   └── make_seed.py        ← regenerates the starter workbook (needs openpyxl; you rarely need it)
├── site/                   ← what gets deployed
│   ├── index.html          ← the portfolio
│   ├── cv.html             ← printable CV from the same data
│   ├── content.json        ← generated
│   └── assets/{css,js,img} ← put your images in assets/img/
└── .github/workflows/deploy.yml   ← builds & deploys on every push
```

Two themes share the same workbook: **garden** (liquid-glass tiles over a living pixel-art koi pond, a new
pond on every page load at the visitor's time of day, light and dark tiles from the visitor's system — see
below) and **terminal** (black and white with one yellow: boot sequence, typed commands, ASCII banner
or ASCII portrait, a rotating ASCII wireframe, an animated character field behind the page,
text-scramble hovers, single-key shortcuts and a working prompt — try `help`). In the terminal theme
the ML-history story lives on its own page, `history.html`, where the diagrams are rendered as ASCII.
`Settings.theme` picks the theme GitHub Pages serves; visitors can toggle. `SETUP.md` is the
step-by-step walkthrough.

## 1. Run it locally

```bash
python studio.py
```

Opens the studio at <http://localhost:5173/studio> (preview at <http://localhost:5173/>). It watches
`content.xlsx`: save in Excel and the browser reloads. No dependencies beyond Python 3.10+.

Opening `site/index.html` directly from the file system does **not** work (browsers block `fetch`
on `file://`) — always go through `studio.py` or any static server.

## 2. Edit the content

Open `content.xlsx`. The `_README` sheet inside explains everything; the short version:

| Sheet | What it is |
|---|---|
| `Settings` | key / value pairs: name, headline, rotating roles, colours, fonts, links to CTAs, hero era… |
| `Sections` | one row per section: `id` (= sheet name), `title`, `eyebrow`, `intro`, `layout`, `order`, `era`, `doodle`, `columns`, `visible`, `cta_label`, `cta_link` |
| `Journey` | the eras of the ML-history story: `id`, `year`, `title`, `insight`, `shape`, `color` |
| `Links` | social links: `label`, `url`, `icon`, `show_in` (all / nav / hero / footer / contact) |
| `Text` | every word the site prints that is not your content: buttons, hints, prompt commands, help text, boot lines, footer. Change a value; delete the row to get the default back. `{placeholders}` are filled by the site. |
| **any other sheet** | a section. Each row is an item, each column a field. |

**Adding a section** = add a sheet, add a row in `Sections` to choose its layout/order/era. A sheet
that is not listed in `Sections` still shows up (as cards, at the end).
**Adding an item** = add a row. **Adding a field** = add a column — unknown columns are rendered as
small "detail" chips so nothing is lost. **Hiding** = `hidden` = yes on the row, or `visible` = no on
the section. Sheets whose name starts with `_` are ignored.

### Layouts

| `layout` | Use for | Notable columns |
|---|---|---|
| `timeline` | experience, education | `title`, `org`, `location`, `start`, `end`, `description`, `tags`, `icon` |
| `cards` | projects (click opens a detail modal) | `title`, `subtitle`, `description`, `tags`, `link`, `link_label`, `links`, `image`, `images`, `featured`, `status`, `date`, `color`, `icon` |
| `tags` | skills | `title`, `group`, `level` (1–5), `icon`, `link` |
| `stats` | headline numbers | `value`, `label`, `icon` |
| `text` | about | `title`, `description`, `image` |
| `list` | achievements, certifications, talks | `title`, `subtitle`, `date`, `description`, `link`, `icon`, `group` |
| `gallery` | pictures | `image` / `images`, `caption` |
| `table` | anything tabular | every column becomes a table column |
| `contact` | contact block | `title`, `subtitle`, `link`, `icon` (+ the `Links` sheet) |

`description` understands a little markdown: blank line = paragraph, `- ` = bullet, `**bold**`,
`*italic*`, `` `code` ``, `[text](https://url)`. `tags` / `tools` are comma- or semicolon-separated.
`links` holds several links: `GitHub|https://… ; Paper|https://…`. Dates can be `2026-06`, `Jun 2026`,
`2026`, `Present`, or real Excel dates. `icon` is an emoji or one of the doodle names:
`brain chip network graph lightbulb rocket book trophy medal mail pin coffee code heart flask globe
star sparkle wave squiggle neuron github linkedin twitter link download`.

### The ML-history journey

`Journey` rows are the eras. `shape` picks the architecture the network morphs into:
`neuron`, `perceptron`, `mlp`, `cnn`, `deep`, `transformer`, `constellation`. Assign an era to each
section with the `era` column in `Sections`; several sections may share one. `Settings.hero_era`
chooses the diagram on the hero card. The side rail (desktop) lists the eras in the
order they appear and shows the active era's insight. Rewrite the insights, reorder, add or remove
eras freely — the diagram follows.

Other knobs in `Settings`: `show_journey_rail`, `roles` (rotating words), `availability` pill, CTAs,
`resume_url`. `color_*`, `font_display`, `font_hand`, `font_body` and `show_grain` only style the
printable CV page.

### Themes

| Setting | Meaning |
|---|---|
| `theme` | `garden` or `terminal` — the theme the site opens with (and what GitHub Pages serves) |
| `theme_toggle` | yes/no — show the switch in the header |
| `garden_intro_seconds` | how long the garden shows by itself before the page arrives (default 5, 0 = off) |
| `garden_font_display`, `garden_font_body` | Google Fonts for the garden theme (default Jersey 10, and the visitor's system font) |
| `terminal_user` | prompt text, e.g. `harsh@portfolio` |
| `terminal_bg`, `terminal_fg`, `terminal_dim`, `terminal_accent` | terminal colours (black, white, grey, the one yellow) |
| `terminal_history` | yes/no — link to `history.html` (ML history as ASCII diagrams) |
| `terminal_boot` | yes/no — boot sequence on first load |
| `hero_note_terminal` | optional extra line under the terminal hero |
| `terminal_font` | any Google monospace font (default JetBrains Mono) |
| `terminal_scanlines` | yes/no — CRT scanline overlay |

A visitor's choice is remembered in their browser; `?theme=garden` / `?theme=terminal` in the URL
forces one. The terminal prompt understands `help`, `ls`, `cat <section>`, `open <project>`,
`history`, `invert`, `theme garden`, `cv`, `email`, `top`, `clear`. Single keys when not typing:
`h` home, `p` projects, `c` contact, `i` invert, `/` prompt, `?` help. If `Settings.avatar` is set the
terminal hero shows it as an ASCII portrait; otherwise a rotating ASCII wireframe.

### The garden theme

`site/koi/` holds the garden: `index.html` (a Rust + WebAssembly engine in one file) and
`koi-sanctuary.js`, both copied unchanged from the koi-zen-garden project. To update the garden, copy
those two files again. Nothing else is needed on the server.

- `garden.js` leaves everything about the garden to chance on every page load, with at least 57 % water
  (`newScene`). The garden starts at the visitor's local time and runs at the pace of a real day
  (`localHour`, `REAL_TIME`), so at night the garden is dark. It also runs the corner button that hides the page; `Esc` brings it back.
- `glass.js` paints the tiles with WebGL2: the rim bends the garden (Snell's law, slight colour fringe),
  the middle is frosted and has a brightness limit (`GLASS` in `garden.js`) that keeps text readable over any
  season and hour. It needs WebGL2 (tested in Chrome); without it the tiles are frosted with CSS.
- The garden shows by itself first (`garden_intro_seconds`). Scrolling, swiping or any key brings the page at
  once; links to a section and the way back from the history page skip it.
- While the garden is on its own, a button flips it between pixel art and its micro-ASCII look; the glass bends the
  letters too.
- `?theme=garden&view=garden` opens the garden alone and leaves it there. A small note points at the button that
  opens the portfolio. The GitHub profile links to this address.
- `garden.css` is scoped to `html.theme-garden`, light and dark colours at the top.

### Show / hide — what gets published

Every part of the site is a switch in `Settings` (yes/no): `show_nav`, `show_footer`,
`show_scroll_cue`, `show_era_note`, `show_hero_note`, `show_roles`, `show_socials`, `show_location`,
`show_availability`, `show_generated_line`, `show_journey_rail`, `show_scene` (pixel diagrams), `paper_modal`,
`show_section_numbers`, `show_status_bar`, `show_clock`, `show_prompt`, `show_shortcuts`,
`terminal_field`, `terminal_wireframe`, `terminal_banner` (ascii / text / none), `terminal_typing`,
`terminal_boot`, `terminal_scanlines`, `theme_toggle`. Pages: `show_cv_page`, `show_history_page` —
a page switched off is not linked and is **removed from the deployed site** by the workflow.

Per section, in `Sections`: `visible` (anywhere), `themes` (all / garden / terminal), `show_in_nav`,
`show_in_cv`, `nav_label` (menu text), `command` (custom terminal command such as `cat work.log`).
Per era, in `Journey`: `visible`. Per row: `hidden`.

The studio dashboard's **Will publish** line shows the resulting theme, pages and sections. New
switches added by a later version of the site can be appended to your workbook with
`python tools/upgrade_workbook.py` (needs openpyxl, keeps a `.bak.xlsx`); the site works without
it, the defaults are built in.

### Images

Drop files in `site/assets/img/` and refer to them by file name (`me.jpg`) in `image`, `images`
or `Settings.avatar`. Full URLs work too. The studio warns about missing files.

## 3. Publish to GitHub Pages

1. Create an **empty** repository on GitHub (e.g. `portfolio`, or `<you>.github.io` for a root site).
2. In the studio's **GitHub** card paste the repository URL and click **Connect GitHub**
   (or: `python studio.py init --remote https://github.com/<you>/<repo>.git`).
3. Click **Publish to GitHub** (or `python studio.py publish -m "first version"`).
   This builds `content.json`, commits everything and pushes `main`.
4. **Once**, on GitHub: repository → *Settings* → *Pages* → *Build and deployment* → Source:
   **GitHub Actions**. The included workflow runs on every push, rebuilds `content.json` from the
   workbook on the runner and deploys `site/`. The site appears at `https://<you>.github.io/<repo>/`
   in about a minute (the studio shows the link and the Actions page).

After that the loop is: edit Excel → save → check the preview → Publish. Editing `content.xlsx`
alone is enough; the workflow regenerates the JSON.

## The garden on your GitHub profile

GitHub shows a README at the top of your profile when it sits in a public repository named exactly like your
user name. A profile cannot run the garden itself (no scripts, no iframes), so it shows the loops in
`preview/`, day or night to match the reader's GitHub theme, and opens the garden alone when clicked.
`preview/PROFILE_README.md` holds the text to paste there.

## Customising further

- Layout renderers are small functions in `site/assets/js/app.js` (`RENDERERS`) for the garden theme
  and `site/assets/js/terminal.js` for the terminal theme. Add one in each, and the new `layout`
  value is available in the `Sections` sheet.
- The architecture layouts are `site/assets/js/layouts.js` (shared by the pixel diagrams in `garden.js` and the ASCII
  diagram renderer `ascii-diagram.js` used on `history.html`). ASCII banner/portrait, text scramble,
  the rotating wireframes and the character field are in `ascii.js` / `ascii-fx.js`.
  Each returns node positions and directed edges.
- Doodle icons are hand-drawn SVG paths in `site/assets/js/doodles.js`.
- Garden colours and spacing tokens are at the top of `site/assets/css/garden.css`; `style.css` is the base
  both themes and the printable CV page share.

## Troubleshooting

- **Preview shows "Could not load content.json"** — run `python studio.py` (it builds the file) and
  open the page through the server, not from the file system.
- **Excel says the file is locked / build says "locked"** — Excel holds the file while saving; the
  watcher retries automatically.
- **Publish fails with "Please tell me who you are"** — run once:
  `git config --global user.name "Your Name"` and `git config --global user.email you@example.com`.
- **Pushed but nothing deployed** — enable Pages with Source = GitHub Actions (step 4) and check the
  Actions tab for the run log.
- **No garden** — it needs WebAssembly SIMD (any current browser) and a web server. The page still
  renders everything else without it.
