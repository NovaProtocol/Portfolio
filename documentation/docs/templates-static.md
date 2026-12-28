# Templates and Static Assets

## Template Layout

`apps/templating.py` builds one Jinja2 environment with a `ChoiceLoader` over
these directories:

```text
apps/templates/
apps/home/templates/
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
| `static/vendor/design/` | Local flat dark design kit and shared components |
| `static/vendor/fonts/` | Inter and JetBrains Mono CSS and font files |
| `static/vendor/font-awesome/6.7.2/` | Font Awesome CSS and webfonts |
| `static/vendor/highlight/11.11.1/` | highlight.js script and theme |
| `static/vendor/theme.js` | Theme toggle script |
| `static/js/` | Contact, error, project status and code-demo scripts |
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
Node.js. `base.html` requests `/static/css/tailwind.css?v=4`; bump the query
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
`static/js/code-demo/demos/` registers one demo. The home template loads the
local highlight.js script before these files.

## Contact Control

The header's Contact trigger is an `<a href="mailto:...">` so it still works
without JavaScript. `static/js/contact.js` opens a panel with the address, a
copy button, a mailto link and a Gmail compose link. The home page contact
section uses the same copy button.

`CONTACT_EMAIL` is defined once in `apps/config.py` and exposed to templates as
`contact_email`. The panel styles live in the `head_assets` block of
`apps/templates/base.html`.

## Project Status Indicators

`projects/_card.html` and `projects/detail.html` render a
`.status-indicator[data-slug]` with a `.status-dot` and `.status-text` starting
at `...`. Both pages load `static/js/status.js` (`?v=1`). On load and every 30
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
