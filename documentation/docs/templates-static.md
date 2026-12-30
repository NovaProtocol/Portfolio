# Templates and Static Assets

## Template Layout

`apps/templating.py` builds one Jinja2 environment with a `ChoiceLoader` over
these directories:

```text
apps/templates/
apps/home/templates/
apps/about/templates/
apps/projects/templates/
apps/resume/templates/
```

The shared shell is `apps/templates/_shell/base.html`. It contains the HTML
document, local stylesheet and script links, the `.ui-navbar` markup, the theme
toggle, the footer and blocks for page title, assets, navigation and scripts.
`apps/templates/base.html` extends it and supplies the Portfolio title, local
Font Awesome stylesheet, contact panel markup and page scripts.

Route templates extend `base.html`:

```text
home/templates/home/index.html
about/templates/about/index.html
projects/templates/projects/index.html
projects/templates/projects/_card.html
projects/templates/projects/detail.html
resume/templates/resume/index.html
```

The resume print pages `page1.html`, `page2.html` and `view.html` are standalone
documents. They do not extend `base.html`.

## Static Assets

`create_app()` mounts `static/` at `/static`:

```python
app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")
```

Templates refer to files with `url_for('static', filename='...')`. The
`url_for` helper in `apps/templating.py` maps the known route names and the
`static` endpoint to paths used by this app.

| Path | Contents |
| --- | --- |
| `static/css/tailwind.css` | Compiled Tailwind CSS |
| `static/src/input.css` | Tailwind input and app tokens |
| `static/css/mage-chat.css` | Hero Nova character, arrow and chat panel styles |
| `static/vendor/design/` | Local flat dark design kit and shared components |
| `static/vendor/fonts/` | Inter and JetBrains Mono CSS and font files |
| `static/vendor/font-awesome/6.7.2/` | Font Awesome CSS and webfonts |
| `static/vendor/highlight/11.11.1/` | highlight.js script and theme |
| `static/vendor/animejs/5.1.0/` | Vendored anime.js 5.1.0 bundle and license |
| `static/vendor/theme.js` | Theme toggle script |
| `static/js/` | Contact, error, project status, scroll background, mage chat and code-demo scripts |
| `static/assets/images/` | Project card previews and resume images |

All of these files are served from the same origin. Templates do not load
stylesheets, fonts or scripts from external CDNs. The Content-Security-Policy
allows `'self'` for scripts, styles, fonts and images, and `data:` for images.

## Vendored Assets

The design kit, shell script, Font Awesome and highlight.js copies are stored in
this repository. Update them in place and bump the `?v=` query string on the
link in the shell or template when the file changes. Font Awesome's CSS expects
its webfonts in `../webfonts/`; keep that directory beside `css/`.

## Tailwind

`tailwind.config.js` scans `apps/**/*.html` and `apps/**/*.py`. It maps
`ui-*` colors to the CSS variables defined by the design kit.

```bash
npm run build
```

This runs `tailwindcss -i ./static/src/input.css -o ./static/css/tailwind.css
--minify`. The compiled file is committed so the Docker image does not need
Node.js. `base.html` requests `/static/css/tailwind.css?v=18`; bump the query
string after rebuilding so browsers fetch the new file.

## Tags

`apps/tags.py` contains `TAG_LINKS`, a mapping from technology names to
reference URLs, and `tech_tag()`. Known tags render as an anchor with
`class="tag"`; unknown tags render as a plain span. The function is registered as
the `tech_tag` template global in `apps/templating.py`.

## Filters and Globals

`apps/templating.py` registers:

- `redact`, `strip_redact`, `redact_marked`: resume redaction helpers.
- `tech_tag`: technology tag markup.
- `url_for`: path builder for the app's routes and static files.
- `now`: current UTC datetime.
- `contact_email`: value of `Settings.CONTACT_EMAIL`.

## Code Demos

`static/js/code-demo/engine.js` types and highlights code, `registrar.js`
collects demos, and `demos.js` runs them in sequence. Each file in
`static/js/code-demo/demos/` registers one demo. The home template loads these
original scripts and the local highlight.js stylesheet/script unchanged in the
hero code window. `engine.js` supports an instant mode used by `demos.js` when
`prefers-reduced-motion: reduce` is set; the first demo finishes immediately
and does not loop. The code pane keeps a rolling 20-line window with matching
line numbers, and the terminal output pane keeps at most the latest 5 output
lines, dropping the top line as new ones arrive. `static/src/input.css` locks
`#terminal-output` to the height of five lines
(`calc(5 * 0.78rem * 1.5 + 1.5rem + 1px)`), so output appearing, rolling or
clearing does not shift the code box.

## Scroll Backdrop and Progress Marks

`static/js/scroll-background.js` is loaded on every page through `base.html`.
It reads scroll position from a passive listener, caches section geometry, layer
height and part bounds on load, resize, font load and ResizeObserver, and writes
transforms directly to the four `.machine-layer` elements, the per-section glow
copies and the foreground progress bar and rail dot. There are no per-frame
`getBoundingClientRect` calls, root custom property writes or
requestAnimationFrame delay. `_shell/base.html` provides one continuous backdrop
and foreground host: `#scroll-bg` contains the soft radial glows and the far,
mid and near `.machine-layer` elements, and `#scroll-fore` holds the foreground
`.machine-layer`. The same four layer elements stay in place across every
section; the page does not create per-section scenes or clip sections. The
layers carry inline SVG mechanical art and a far-layer `.machine-grid`
blueprint grid: gears, cams, springs, slider-crank pistons, linkage arms, belts,
pulley blocks, drafting marks, schematics and rulers. Parts are built once into
the hidden `svg.machine-source` `<defs>`, and each layer contains one clipped
`.machine-band` per `.scroll-section` on the page with a `<use>` copy of that
layer's parts, so the same continuous geometry animates across every section
boundary. Running
mechanisms move with scroll progress while idle parts stay locked, and only
parts whose cached bounds intersect the viewport update. Closed parts render an
opaque surface-variant and accent mix `.m-body` fill before their stroke lines,
so overlapping parts occlude each other instead of stacking ghost linework. A
theme-surface scrim dims the backdrop across the 5%-95% content column while
leaving the outer edges transparent, drawn by `.scroll-bg::after`, and the
foreground overlay keeps its edge-only mask (clear from 4.5% to 95.5%) and
unfilled silhouettes. The four layers travel 14vh, 34vh, 62vh and 100vh over a
full scroll, so they slide relative to one another. Inner SVG styles use bare
class selectors with inherited custom properties (`color`, `--machine-body`,
`--machine-stroke`, `--fore-body-fill`) so they apply inside the `<use>` shadow
tree. Per-layer ink alpha, inner styles and the mobile reductions live in
`static/src/input.css` next to the scrim gradient.

Each `.scroll-section` declares `data-scene`, `data-scene-index` and
`data-scene-label`. The home page uses `hero`, `electronics`, `web`,
`backend`, `mechanical`, `ml`, `mobile` and `cta`; the About page uses
`about`, `skills`, `education`, `experience`, `awards` and `contact`. The
script picks the active section from
cached section and separator tops against a 55% viewport probe, with the last
section forced active at the page end, and writes that scene id to
`data-scene` on the root, `#scroll-bg` and `#scroll-fore`. Accents mix the
`--ui-*` tokens: hero primary mint, electronics warning/info amber, web
info/primary blue, backend success/info green, mechanical warning/error orange,
ml primary/info blue, mobile info/success teal, cta primary/success teal,
about info blue, skills warning amber, education info/error violet, experience
success green, awards warning/error orange and contact primary/info cyan. Every `.machine-band` and the viewport-clipped `.scroll-glow-band`
wrappers carry their section's `data-scene`, so the same backdrop ink,
`.m-body` fills and glows are section-banded instead of globally cross-faded.
The band clips use cached section tops and bottoms; machine bands adjust the
clip by the layer's current translate in layer-local coordinates, and glow
bands clip in viewport coordinates, so boundaries stay on the separator top
edge while scrolling and multiple visible boundaries produce multiple accent
bands. The clip update is synchronous in the scroll listener. Pages without
`.scroll-section` stay on the `default` scene accent with one full-viewport
band per layer.

The home and About templates give each bordered section a
`.section-separator` solid filled block: a full-width accent band
(`clamp(3rem, 4.5vw, 3.75rem)` tall) with the index mark and label inside the
block. The home hero and the About intro have no separator. The fill mixes `--scene-accent`
with the theme surface (82% accent over the dark surface with near-black ink;
72% accent over `--ui-on-surface` in light theme with white ink, at or above
4.5:1 contrast). Markup carries `data-separator`, `data-separator-index` and
`data-separator-label`; the hero has no separator. Backdrop ink and body fills
use `--scene-accent` / `--scene-accent-2` with the same alpha and opaque-fill
rules as before, and the two glows use those tokens as well. Tech chips
(`.tag`) and status tags (`.tag--operational`, `.tag--in-progress`,
`.tag--halted`) use an opaque theme surface and border; light-theme status tags
use darker ink for 4.5:1 contrast.

Under `prefers-reduced-motion: reduce`, the single backdrop renders a static
frame at progress 0.30 with direct layer transforms and no scroll-driven
rotation or glow movement; the per-section accent bands still clip at their
section boundaries with no transition. Scrolling updates the active section
metadata, band clips and progress marks. Scroll updates stop while the document
is hidden. `_shell/base.html` provides `.scroll-progress`, `.scroll-rail`,
`.scroll-bg` and `.scroll-fore`; styles live in `static/src/input.css`.

`static/src/input.css` also themes native scrollbars. `color-scheme` follows
`data-theme`, WebKit scrollbars use a 10px transparent track and rounded
`--ui-primary` thumb, and Firefox gets `scrollbar-width: thin` with the same
thumb over a transparent track. This covers the page scrollbar, `#terminal-output`
in the hero code window (which normally fits its rolling 5-line output without
overflowing), the mobile `.resume-wrap` horizontal scroller and any other
in-page scroller; the resume iframe documents clip overflow and the project
preview iframes load remote pages whose own scrollbars are outside the site
stylesheet.

## Hero Code Window

The hero code window uses the original v1 inline styles from the home template
with the shared theme tokens (`--bg-secondary`, `--border`,
`--text-secondary`, `--accent`), the local highlight.js
`atom-one-dark.min.css` stylesheet and the inline transparent `.hljs` reset.
`static/src/input.css` does not override `#code-window` tokens or the
highlight palette; the terminal pane keeps its inline translucent dark surface.

## Hero Nova Character and Chat Panel

`static/css/mage-chat.css` and `static/js/mage-chat.js` add the chibi Nova
character sitting semi outside the bottom-right corner of the original
`#code-window` inside `#hero-stage`, in front of the box. The SVG is inline once in the template as
`#mage-hero` (viewBox `0 0 220 240`, `.nova` root); `mage-chat.js` switches
`data-s` between `typing`, `annoyed` and `talking`. Typing animates the head nod, alternating hand taps, keyboard
flashes and eye blinks; annoyed shows crossed arms, pout, mad brows and the
anger vein; talking shows ranting arms, yap, head shake and the `#@!%` bubble.
Clicking the character dismisses an open chat, restores the talk button label
and switches him to `typing`; it works while idle or chatting, and a reply
landing after dismissal keeps him typing. The Nova keyframes
are prefixed `nova-` so they do not collide with the code box's `blink` cursor
keyframe. There is no chat-header avatar; all Nova animations and transitions
are disabled under `prefers-reduced-motion: reduce`.

The stage sets `isolation: isolate`; `.mage-scene` uses `z-index: 5` and the
arrow `z-index: 6`, above the code box and the chat panel (`z-index: 3`). Offset
negative `right`/`bottom` values leave Nova semi outside the bottom-right
corner with the rest overlapping the box edge, fully visible in front; the
scene is never hidden in the chat state, so Nova stays in the exact same page
position while chatting. On screens at least 421px wide the chat form and note
reserve `5.5rem` right padding so the front character does not cover the input
or send button. He stays clickable while chatting (clicking him closes the
panel, restores the talk button label and returns to typing). He is typing on the page
before chat, annoyed whenever the chat is open and not answering, talking while
a reply is in flight, and annoyed again when the reply or error lands (or
typing if the chat was dismissed meanwhile).

The `#mage-chat-panel` header reuses the exact code box header markup and inline
styles: same padding, bottom border, 10px traffic-light dots and JetBrains Mono
filename, with `#mage-chat-title` copying `#file-name` whenever chat opens.
The body below is messenger style: `.mage-msg--user` bubbles align right in
`--ui-primary` with `--ui-on-primary` text, `.mage-msg--assistant` bubbles align
left in `--ui-surface-variant`, corners use a rounded pill radius with a 5px
tail corner, `.mage-chat__input` is a pill composer and `.mage-chat__send` is a
40px circular paper-plane button with a visually hidden label. The live status
line `#mage-chat-status` is visually hidden.

The `Talk to this guy` button (`#talk-to-this-guy`, label in
`#talk-to-this-guy-label`) sits beside `Contact me` in the hero action row,
with an inline SVG arrow drawn from the button toward the character. Opening
chat changes the button label to "Nvm, get back to work" and sets
`aria-expanded="true"`; clicking the button again or clicking Nova closes the
panel, restores "Talk to this guy" and `aria-expanded="false"`, and returns
Nova to typing. `.hero-talk-btn` reserves `min-width: 14rem`
(`10.25rem` at 420px and below) so both labels fit without wrapping the action
row or shifting the box on open. `drawArrow()` measures the button, box and character rects and
builds a hand-drawn curved path outside the box: on desktop a small upward hump
from the button, a dive outside the box's left edge, a belly under the box and
a sweep up to Nova; when stacked two tangent cubics over and down the outside
of the right edge. `sketchCurve()` samples the base cubics, adds deterministic
wobble and emits cubic `C` segments only (no straight `L` segments);
`sketchArrowHead()` draws two uneven curved pen-stroke wings into
`#hero-arrow-head`, and the arrow group uses an SVG `feTurbulence` +
`feDisplacementMap` rough filter for handwritten ink irregularity. Every
sampled path point stays outside the box interior and the endpoint lands on
Nova. The arrow is not hidden in the chat state. Clicking opens
`#mage-chat-panel`
inside `#hero-stage`; the stage leaves the
original box in normal flow with its native height and locks to that box's
current height when chat opens, the panel is absolutely positioned at
`inset: 0`, and `#code-window` stays in layout as `visibility: hidden`, so the
chat panel keeps the exact position and size of the original code box. The script calls only the relative `/api/chat` route,
sends at most 12 turns (24 messages) of history, renders assistant replies as
safe Markdown DOM built with text nodes and elements (no HTML assignment; raw
HTML stays literal except `<br>` line breaks, pipe tables render as real
tables with a horizontal-scroll wrapper, `---` lines become horizontal rules,
links limited to http/https/mailto with `noopener noreferrer`), and keeps the
panel open with an unavailable note on HTTP 503 or 404.

## Discipline Sections

The home page renders its discipline sections and closing call to action on the
server. `apps/routes/home.py` supplies the skill lists, layouts and active
projects, and `home/index.html` includes one `home/_discipline_<layout>.html`
partial per section (`toolkit`, `index`, `grid`, `spec`, `banner`, `split`). The
layout styles live in `static/src/input.css` beside the closing CTA styles: the
`disc-head--*` header variants, the `disc-bench`, `disc-index`, `disc-grid`,
`disc-spec`, `disc-banner` and `disc-split` blocks, the shared `disc-media`
preview wrapper and the `disc-row`, `disc-card` and `disc-platforms` pieces. No
JavaScript is required to read the sections, and the hover transitions and
preview zoom are disabled under `prefers-reduced-motion: reduce`. The compiled
Tailwind stylesheet is versioned in `apps/templates/base.html`.

## Navigation Active State

`apps/templates/base.html` compares the request path to the Home, About,
Projects and Resume routes and adds `is-active` plus `aria-current="page"` to
the matching link. `static/src/input.css` styles the active link with the
primary token.

## Contact Control

The header's Contact trigger is an `<a href="mailto:...">` so it still works
without JavaScript. `static/js/contact.js` opens a panel with the address, a
copy button, a mailto link and a Gmail compose link. The Contact section on the About page
uses the same copy button.

`CONTACT_EMAIL` is defined once in `apps/config.py` and exposed to templates as
`contact_email`. The panel styles live in the `head_assets` block of
`apps/templates/base.html`.

## Project Status Indicators

`projects/_card.html`, `projects/detail.html` and the featured cards on the
home page render a `.status-indicator[data-slug]` with a `.status-dot` and a
`.status-text` starting at `...`. Those pages load `static/js/status.js`
(`?v=1`). On load and every 30
seconds the script fetches `/projects/status` and updates each indicator by slug:
amber while checking, green with `<latency> ms` when online, red with `Offline`
when offline. The indicator's `title` and `aria-label` carry the state, HTTP
status and check time. The endpoint returns the cached probe snapshot and takes
no URL parameter.

## Errors

Request errors render `apps/templates/errors/error.html` for HTML clients or a
JSON error envelope for JSON clients. `static/js/error.js` logs client errors
with the request id and exposes `window.apiFetch`. Server logs use structlog JSON
when available.
