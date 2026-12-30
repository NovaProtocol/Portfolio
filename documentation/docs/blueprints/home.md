# Home Blueprint

`apps/routes/home.py` serves the landing page and the health probe.

## Routes

| Route | Handler | Response |
| --- | --- | --- |
| `GET /` | `apps.routes.home.index` | `home/index.html` |
| `GET /health` | `apps.routes.home.health` | `{"status":"ok"}` |

```python
router = APIRouter()

@router.get("/", response_class=HTMLResponse)
async def index(request: Request):
    return templates.TemplateResponse(request, "home/index.html", _discipline_context())

@router.get("/health")
async def health():
    return {"status": "ok"}
```

The home template extends `apps/templates/base.html`, which extends the shared
shell. The resume-like content moved to `/about/` (see
[About Blueprint](about.md)); the home page is organized by engineering
discipline from the project catalog in `apps/data.py` and the skill groups.

## Discipline Sections

`DISCIPLINES` in `apps/routes/home.py` defines the six discipline sections after
the hero. Each entry carries its title, scene id, summary, layout, skill list and
the projects that fit it best. Skills come from the resume skill groups and the
About skills section; project tags and highlights are selected from each
project's own `tech` and `features` data in `apps/data.py`. Every active project
appears once under the discipline its category, tech and description fit best,
with no repeats. Electronics has no matching active project in the catalog, so
it renders the bench skill layout with no featured project. Mechanical
Engineering, Machine Learning and Mobile mark a featured project only where the
project data matches the section strongly (its category or at least two of the
section's skills in its tech list). The context builder keeps only active
projects, numbers the sections from `02`, derives the per-section project and
skill counts for the stat line, and passes the closing section index plus the
active project count to the template. No skill, project or count is typed into
the template by hand.

| Section | `id` | `data-scene` | Layout | Contents |
| --- | --- | --- | --- | --- |
| Hero | `hero` | `hero` | | Original code typing window, mage character, chat panel and actions |
| Electronics | `electronics` | `electronics` | `toolkit` | Arduino, ESP32, Raspberry Pi, NFC, PLC and Ladder Logic skills, bench kit grid with no project feature |
| Web Development | `web` | `web` | `index` | JavaScript, TypeScript, React, Jinja2, Leaflet, MathQuill and math.js skills, MELE Review, Portfolio and Factorio Multi Server rows |
| Backend & Infrastructure | `backend` | `backend` | `grid` | FastAPI, Flask, SQLAlchemy, MySQL, SQLite, Docker, Caddy, Cloudflare Tunnel, Linux, Granian and Gunicorn skills, GateKeeper, PracticeForge, Homelab and NovaProtocol cards |
| Mechanical Engineering | `mechanical` | `mechanical` | `spec` | AutoCAD, Fusion 360, OnShape, UltiMaker Cura, 3D Printing and SMAW skills, Automated Lawn Mower feature with design notes |
| Machine Learning | `ml` | `ml` | `banner` | PyTorch, ONNX Runtime, jax-js, ResNet-18, Triplet Loss and Reinforcement Learning skills, AI Snake banner card with callouts |
| Mobile | `mobile` | `mobile` | `split` | React Native, Expo, TypeScript, SQLite and NFC skills, Water Billing System split feature and platform list |
| Next | `next` | `cta` | | Closing call to action linking to About, Projects and Contact |

Each section renders its own layout partial from
`apps/home/templates/home/_discipline_<layout>.html`, included by the section
loop in `home/index.html`, so no two sections reuse the same card grid:

- `toolkit` (Electronics): top-rule header with a mono bench-focus aside and a
  numbered bench kit grid of skills, with no project feature.
- `index` (Web Development): split header with the toolkit beside the title and
  a numbered compact project index with no screenshots.
- `grid` (Backend & Infrastructure): header stat line from the section counts,
  one skill strip and a two-column media card grid whose odd last card spans
  the row.
- `spec` (Mechanical Engineering): accent-bar header with an inline tooling
  line, a wide preview above the card body and a two-column detail row with
  design notes.
- `banner` (Machine Learning): centered header and skills, a letterbox preview
  on top of the card and a two-column intro and numbered callout list.
- `split` (Mobile): bar header, details on the left with the preview on the
  right and an indexed platform strip below.

Each project entry renders title, status tag, subtitle, selected tech tags,
optional highlight lines taken verbatim from the project's `features`, and a
link to `url_for('projects_blueprint.detail', slug=slug)`. Only items marked
`featured` in `DISCIPLINES` render the `Featured build` kicker, in the `spec`,
`banner` and `split` layouts. The preview swaps
the light and dark project image through the shared `.project-preview__img`
classes. No section requires JavaScript to read.

The hero action row keeps `See Projects`, `Contact me` and `Talk to this guy`.
`Contact me` points at `/about/#contact`, where the contact section moved.

## Hero code window

The home page keeps the original hero code window markup and loads the local
highlight.js copy and the demo scripts in `static/js/code-demo/` unchanged. The
code pane shows 20 lines at a time: when a new line would overflow, it drops
the top line and advances the line-number gutter (rolling within the 20-line
window). The terminal output pane keeps at most the latest 5 output lines,
dropping the top line as new ones arrive, and is locked to the height of five
lines (`calc(5 * 0.78rem * 1.5 + 1.5rem + 1px)`) so output appearing, rolling or
clearing does not shift the code box. Under `prefers-reduced-motion: reduce`, the first demo completes instantly and stays on screen instead of
looping. There are no external script or stylesheet requests.

## Hero Nova character and chat

The hero right column restores the original `#code-window` inside
`#hero-stage`. A chibi Nova character SVG (`#mage-hero`, viewBox
`0 0 220 240`) is absolutely positioned so he sits semi outside the
bottom-right corner of that box and in front of it: the stage isolates its
stacking context, the scene uses `z-index: 5` (above the code window and the
chat panel at `z-index: 3`) and the arrow uses `z-index: 6`. Negative
`right`/`bottom` offsets leave roughly half of Nova outside the box while the
rest overlaps its bottom-right corner, fully visible (never clipped), and he
remains in the exact same page location in both states. On screens at least
421px wide, the chat form and note reserve `5.5rem` of right padding so the
front character never covers the input or Send button. The character carries
three `data-s` states:

- `typing` (default): head nod, alternating hand taps, keyboard flashes and
  blinking eyes, with the calm brows and smile.
- `annoyed`: crossed arms, pout, mad brows and a throbbing anger vein while he
  sighs and looks sideways.
- `talking`: raised ranting arms, yapping mouth, head shake and a `#@!%` bubble
  while the vein keeps throbbing, used while a chat answer is in flight.

While the chat is open the `Talk to this guy` button changes its own label to
"Nvm, get back to work" (`#talk-to-this-guy-label`, `aria-expanded="true"`).
Clicking that button again, or clicking Nova himself, dismisses the chat,
restores the button label to "Talk to this guy", sets `aria-expanded="false"`
and returns Nova to the `typing` state; this works both before and during a
chat (a pending reply landing after dismissal keeps him typing). The button
reserves the longer label's width so switching labels never wraps the action
row or shifts the box.

The `Talk to this guy` button sits beside `Contact me` in the hero action row.
An inline SVG arrow is a hand-drawn, red-swoosh-shaped pen stroke from the
button to Nova: on desktop it leaves the button with a small upward hump, drops
outside the box's left edge, sweeps in a deep belly under the box and rises to
point at Nova's side; when stacked it curves over the box, slides outside its
right edge and bends left into Nova. `drawArrow()` samples the base cubics,
adds a deterministic hand wobble and joins the points with cubic segments, then
draws a custom two-stroke sketch arrowhead. The arrow group carries an SVG
`feTurbulence` + `feDisplacementMap` rough filter for ink-like irregularity.
It never crosses the box interior and stays visible while chatting.

Clicking `Talk to this guy` (which relabels itself to "Nvm, get back to work"
while open) replaces the box content with the chat panel
`#mage-chat-panel` at the exact same position and size as the original code
box: `#hero-stage` leaves the v1 code window in normal flow with its native
height, the panel is absolutely inset in it, and the script locks the stage to
the box's current height on open while `#code-window` stays in layout as
`visibility: hidden`, so the panel matches the box and never resizes. Nova
stays visible in the same location around the panel's bottom-right corner and
switches to annoyed whenever he is not answering (on open, after a reply and on
errors); each send switches him to talking while `POST /api/chat` is in flight
and back to annoyed when the answer lands. The panel header copies the code box
header exactly: same padding, bottom border, red/yellow/green traffic-light dots
and JetBrains Mono filename; on open `#mage-chat-title` copies the current
`#file-name` so the two headers stay identical. Below it the panel is a
messenger-style thread with right-aligned primary pill bubbles for you,
left-aligned surface pills for Nova, a rounded empty-state pill, a pill
composer input and a circular paper-plane send button; the status live region
is visually hidden. Replies are rendered as safe Markdown built from DOM text
nodes and elements (`strong`, `em`, `code`, `pre`, `ul`/`ol` lists, headings,
blockquotes, pipe tables, horizontal rules and http/https/mailto links opened with
`noopener noreferrer`), never by assigning HTML; raw HTML in a reply stays
visible text except `<br>` tags, which become line breaks. Browser
history is bounded to 12 turns
(24 messages), and HTTP 503 or 404 keeps the panel open in the unavailable
state with a note pointing to the contact links. Under
`prefers-reduced-motion: reduce`, character animations and transitions are
disabled. Below the `lg` breakpoint the stage stacks under the intro with the
same box geometry and no horizontal overflow.

## Motion and background

All page text and cards are visible without scroll-triggered entrance effects.
Motion is limited to a low-contrast scroll-linked mechanical backdrop and
foreground scroll feedback:

- `static/js/scroll-background.js` handles passive scroll events directly and
  caches section geometry, layer height and part bounds on load, resize, font
  load and ResizeObserver. It writes transforms directly to the four
  `.machine-layer` elements, the per-section glow copies and the foreground
  progress marks, with no root custom property writes or per-frame layout
  reads. `_shell/base.html` provides one continuous backdrop and foreground
  host: `#scroll-bg` holds the soft radial glows and the far, mid and near
  `.machine-layer` elements, while `#scroll-fore` holds the foreground
  `.machine-layer`. The same layer elements stay in place across every section
  and page; sections do not mount or clip their own scenes. Closed parts
  (gears, cams, pulleys, wheels, pistons, pivot blocks and plates) carry an
  opaque theme-matched `.m-body` fill behind their strokes, so nearer parts
  occlude farther ones. A theme-surface scrim covers the content column between
  5% and 95% of the viewport width while leaving the outer edges transparent,
  so gears stay vivid near the edges and fade behind text; it is drawn by
  `.scroll-bg::after`. The foreground layer keeps its mask clear from 4.5% to
  95.5%, stays `pointer-events: none` and uses unfilled silhouettes.
- The single backdrop carries mechanical art spread across the full page
  height: gears, cams, pistons, belts, pulleys, springs, linkage arms, drafting
  marks and schematics, with a faint blueprint grid in the far layer and edge
  gear arcs plus ruler ticks in the foreground overlay. Each part is built once
  into a hidden `svg.machine-source` `<defs>` group. Every `.machine-layer`
  contains one clipped `.machine-band` per `.scroll-section` on the page, and
  each band mounts a `<use>` copy of that layer's parts, so all bands share the
  same continuous geometry while carrying their own section accent. Running
  mechanism updates mutate the shared source group and every band copy follows.
  Accent colour comes from each section rather than a separate scene: on the
  home page hero uses primary mint, electronics a warning/info amber, web an
  info/primary blue, backend a success/info green, mechanical a
  warning/error orange, ml a primary/info blue, mobile an info/success teal
  and cta a primary/success teal; on the About page about uses info blue,
  skills warning amber, education an info/error violet, experience success
  green, awards a warning/error orange and contact a primary/info cyan.
  Scoped `[data-scene]`
  token rules in `static/src/input.css` define `--scene-accent` and
  `--scene-accent-2` from the `--ui-*` theme tokens on each section, each
  `.machine-band`, each `.scroll-glow-band` and the `#scroll-bg` /
  `#scroll-fore` hosts.
- Each layer travels a different distance over a full scroll: far 14vh, mid
  34vh, near 62vh, foreground 100vh. Farther layers use smaller, fainter, slower
  parts; nearer layers use larger, stronger, faster parts. Parts sit from just
  above the viewport to roughly 190vh so every layer stays populated across the
  full page scroll.
- Section accents are spatially banded, not cross-faded. Each `.machine-band`
  is clipped in layer-local coordinates from the cached section top and bottom
  adjusted by the layer's current translate, while the viewport-fixed
  `.scroll-glow-band` wrappers clip with the cached section rect directly. The
  clip edges stay exactly on the separator top edge as the page scrolls, so a
  separator in the viewport shows the previous section accent above it and the
  next section accent below it, and multiple visible boundaries produce
  multiple accent bands. The scroll listener updates those clips synchronously
  with no requestAnimationFrame delay. The active section is still chosen from
  cached section and separator tops against a 55% viewport probe, with the last
  section forced active at the page end, and `data-scene`,
  `data-scene-index` and `data-scene-label` are written on the root,
  `#scroll-bg` and `#scroll-fore` as scroll metadata.
- Each part carries `data-mechanism` and `data-running`; rotor groups carry
  `data-spin`. Running mechanisms turn with scroll progress and reverse when
  scrolling up. Idle gears, drafting marks and static schematics never change
  transform. Machine updates run only for shared source parts whose cached
  bounds intersect the viewport, and offscreen parts catch up when they enter
  view.
- Foreground feedback is plain DOM: the top hairline `.scroll-progress` bar, the
  desktop `.scroll-rail` dot, and the `.section-separator` block at each
  bordered section top. The separator is a full-width solid filled band
  (`clamp(3rem, 4.5vw, 3.75rem)` tall) whose fill mixes the section accent with
  the theme surface: 82% accent over the dark surface with near-black ink, and
  72% accent over `--ui-on-surface` in light theme with white ink, both at or
  above 4.5:1. The index mark and label sit inside the block, spaced to the
  container gutters. The block stays static under reduced motion.
- `prefers-reduced-motion: reduce` renders the single backdrop as a static frame
  at progress 0.30 with direct layer transforms and no scroll-driven rotation or
  glow movement; the per-section accent bands still clip at their section
  boundaries as the page scrolls, with no transition. Scrolling only updates
  those clips, active section metadata and the foreground progress marks. Live
  media-query changes switch between static and animated states. Scroll updates
  stop while the tab is hidden (`data-bg-state="hidden"`).
- On screens under 768px the heavy parts and foreground rulers are hidden and
  layer ink alpha drops, leaving small edge peeks and the blueprint grid visible
  without horizontal overflow.
- Backdrop ink and body fills use the `--scene-accent` / `--scene-accent-2`
  theme-token mixes. Per-layer ink alpha is 0.30/0.34/0.42 in dark and
  0.36/0.40/0.48 in light (mobile 0.22/0.26/0.32 and 0.28/0.32/0.38); the
  foreground overlay is 0.12/0.16 and masked to the outer edges. Body fills stay
  opaque with the near layer at 84% surface-variant and far/mid at 92%.
  `[data-theme="light"]` raises ink alpha against the white surface while the
  theme-surface scrim keeps content text contrast at or above 4.5:1. Tech chips
  and status tags render on an opaque theme surface with a primary-tinted
  border, and status tag colours use theme-success/warning/error tokens with
  darker light-theme ink.
- Native scrollbars follow the active theme: `color-scheme` matches the theme,
  the page and the hero terminal pane get a thin primary-coloured thumb over a
  transparent track, and the terminal pane's rolling output window keeps the
  latest lines in view without scrolling.
- The hero code window uses the original template styling and shared theme
  tokens (`--bg-secondary`, `--border`, `--text-secondary`, `--accent`) with
  the local highlight.js `atom-one-dark` stylesheet and the inline transparent
  `.hljs` reset; there is no separate `#code-window` token override in
  `static/src/input.css`. The terminal pane keeps its inline translucent dark
  surface from the template.

## Health and Caddy

Caddy forwards `/health` to `portfolio_main:8000`:

```caddyfile
:7011 {
    handle /health {
        reverse_proxy portfolio_main:8000
    }
    handle {
        reverse_proxy portfolio_main:8000
    }
}
```

Compose probes the container directly:

```yaml
healthcheck:
  test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"]
```

Manual checks:

```bash
curl http://127.0.0.1:8000/health
curl -i http://127.0.0.1:7011/health
```
