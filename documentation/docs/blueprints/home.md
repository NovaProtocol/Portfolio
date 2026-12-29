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
    return templates.TemplateResponse(request, "home/index.html", {})

@router.get("/health")
async def health():
    return {"status": "ok"}
```

The home template extends `apps/templates/base.html`, which extends the shared
shell. It renders the introduction, tech tag groups, education and experience
sections, and the contact section. Tech tags use `tech_tag()` and the link table
in `apps/tags.py`.

The home page loads the local highlight.js copy and the demo scripts in
`static/js/code-demo/` to animate the code window. The code and terminal panes
have fixed heights so typing does not shift the hero. The code pane shows 20
lines at a time: when a new line would overflow, it drops the top line and
advances the line-number gutter (rolling within the 20-line window). The
terminal output pane keeps the latest 5 output lines (trimming until they fit
the 120px pane) so new output drops the top line instead of hiding below a
scrollbar. Under `prefers-reduced-motion: reduce`, the first demo completes
instantly and stays on screen instead of looping. There are no external script
or stylesheet requests.

## Motion and background

All page text and cards are visible without scroll-triggered entrance effects.
Motion is limited to a low-contrast scroll-linked mechanical backdrop and
foreground scroll feedback:

- `static/js/scroll-background.js` reads page scroll progress on
  `requestAnimationFrame` and writes `--scroll-p`, `--bg-p`, `--par-far`,
  `--par-mid`, `--par-near` and `--par-fore` on the root element. The fixed
  `.scroll-bg` layer in `_shell/base.html` holds two soft radial colour fields
  that drift with `--bg-p` plus three background layers (`#machine-far`,
  `#machine-mid`, `#machine-near`) of inline SVG mechanical art built by the
  script. Closed parts (gears, cams, pulleys, wheels, pistons, pivot blocks and
  plates) carry an opaque theme-matched `.m-body` fill behind their strokes, so
  nearer parts occlude farther ones. A fixed theme-surface scrim
  (`.scroll-bg::after`) covers the content column between 5% and 95% of the
  viewport width while leaving the outer edges transparent, so gears stay vivid
  near the edges and fade behind text. A fourth `.scroll-fore` layer
  (`#machine-fore`) sits above the content; its mask is clear from 4.5% to
  95.5% so only edge gear peeks and ruler ticks show, and it stays
  `pointer-events: none` with unfilled silhouettes.
- Each layer travels a different distance over a full scroll: far 14vh, mid
  34vh, near 62vh, foreground 100vh. Farther layers use smaller, fainter, slower
  parts; nearer layers use larger, stronger, faster parts. Parts are spread
  from just above the viewport to roughly 200vh so the whole page stays
  populated: gears of varied sizes, idle gear pairs and trains, cams, springs,
  slider-crank pistons, linkage arms, belt drives, pulley blocks, drafting
  marks, schematics, a faint blueprint grid in the far layer, and edge gear
  arcs plus ruler ticks in the foreground overlay.
- Each part carries `data-mechanism` and `data-running`; rotor groups carry
  `data-spin`. Running mechanisms turn with scroll progress and reverse when
  scrolling up. Idle gears, drafting marks and static schematics never change
  transform. The scroll frame is the only animation loop and it runs on demand
  from scroll events, not continuously while idle.
- Foreground feedback is plain DOM: the top hairline `.scroll-progress` bar, the
  desktop `.scroll-rail` dot, and the `.scroll-section::before` accent line on
  each bordered home section. Each section sets `--section-p` from its position
  in the viewport, so the line fills while scrolling down and reverses when
  scrolling up.
- `prefers-reduced-motion: reduce` freezes the backdrop and all machinery at
  progress 0.30, sets section accent lines static, and keeps the foreground
  progress marks direct. Live media-query changes switch between static and
  animated states. The backdrop frame loop stops while the tab is hidden
  (`data-bg-state="hidden"`).
- On screens under 768px the heavy parts and foreground rulers are hidden and
  layer ink alpha drops, leaving small edge peeks and the blueprint grid visible
  without horizontal overflow.
- Backdrop ink and body fills use the `--ui-*` theme tokens. Per-layer ink alpha
  is 0.30/0.34/0.42 in dark and 0.36/0.40/0.48 in light (mobile 0.22/0.26/0.32
  and 0.28/0.32/0.38); the foreground overlay is 0.12/0.16 and masked to the
  outer edges. Body fills stay opaque with the near layer at 84% surface-variant
  and far/mid at 92%. `[data-theme="light"]` raises ink alpha against the white
  surface while the same pale mint fills and theme-surface scrim keep text
  contrast at or above 4.5:1. Tech chips and status tags render on an opaque
  theme surface with a primary-tinted border, and status tag colours use
  theme-success/warning/error tokens with darker light-theme ink.
- Native scrollbars follow the active theme: `color-scheme` matches the theme,
  the page and the hero terminal pane get a thin primary-coloured thumb over a
  transparent track, and the fixed terminal pane keeps its 120px height while
  its rolling output window keeps the latest lines in view without scrolling.
- The hero code window stays a dark terminal in both themes: `#code-window`
  scopes dark panel tokens (`--code-bg`, `--code-terminal-bg`, `--border`,
  `--text-secondary`, `--accent`) so the inline demo output colours and the
  highlight.js palette stay readable, the terminal pane uses the explicit
  `#0b0f17` surface instead of a flat grey, and `#code-window` token colours
  keep every syntax colour at 4.5:1 or higher against `#0d1117`.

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
