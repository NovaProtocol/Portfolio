# Projects Blueprint

`apps/routes/projects.py` defines the catalog router with the prefix
`/projects`.

## Routes

| Route | Handler | Response |
| --- | --- | --- |
| `GET /projects/` | `apps.routes.projects.index` | `projects/index.html` with active projects |
| `GET /projects/status` | `apps.routes.projects.project_status` | Cached JSON array of live status probes |
| `GET /projects/info/{slug}/` | `apps.routes.projects.detail` | `projects/detail.html` or 404 |

`ordered_projects()` returns active projects sorted by `PROJECT_PRIORITY` in
`apps/data.py`, highest first. Projects without a priority entry sort last. The
weight is not rendered.

```python
@router.get("/", response_class=HTMLResponse)
async def index(request: Request):
    return templates.TemplateResponse(
        request, "projects/index.html", {"projects": ordered_projects()}
    )
```

## Live Status

`apps/status.py` probes every active project with a `url` concurrently, using
`httpx.AsyncClient` with a 4 second timeout (`PROBE_TIMEOUT_SECONDS`). Any HTTP
response, including 4xx and 5xx, counts as online; a network error or timeout
counts as offline. The endpoint takes no URL parameter and probes only URLs from
`PROJECTS`.

`GET /projects/status` returns a JSON array in project priority order with one
entry per active project that has a URL:

```json
[
  {
    "slug": "portfolio",
    "online": true,
    "status_code": 200,
    "latency_ms": 142,
    "checked_at": "2026-12-28T11:22:20.436288+00:00"
  }
]
```

An offline entry has `"online": false` and `"status_code": null`. Snapshots are
cached in memory for 25 seconds (`STATUS_CACHE_TTL_SECONDS`); concurrent requests
share one refresh. The response sends `Cache-Control: no-store` so browsers do
not keep a stale snapshot.

## Data Source

`apps/data.py` contains:

- `PROJECTS`: a dictionary keyed by slug.
- `PROJECT_CATEGORIES`: display names for the filter chips.
- `DEFAULT_CATEGORIES`: categories selected on first load.
- `PROJECT_PRIORITY`: ordering weights.

## Project Fields

| Field | Required | Meaning |
| --- | --- | --- |
| `active` | Yes | `true` includes the project in listings |
| `categories` | Yes | Keys from `PROJECT_CATEGORIES` |
| `title` | Yes | Display name |
| `title_prefix` | No | Small text above the title |
| `subtitle` | Yes | One-line context |
| `description` | Yes | String or list of paragraphs |
| `tech` | Yes | Object with `web`, `mobile` and `lib` tag lists |
| `features` | No | List of feature bullets |
| `status` | No | `operational`, `in progress` or `halted` |
| `status_reason` | No | Short explanation for the status |
| `note` | No | Note displayed in a callout |
| `reason` | No | Paragraph shown under "Why it exists" |
| `url` | No | Live site URL; used for the embed and status check |
| `github` | No | Repository URL |
| `image` | Yes for active projects | Path under `static/` for the light preview and the detail fallback |
| `image_alt` | Yes for active projects | Alt text describing the light preview image |
| `image_dark` | Yes for active projects | Path under `static/` for the dark preview image |
| `image_dark_alt` | Yes for active projects | Alt text describing the dark preview image |
| `links` | No | List of `{name, url, icon}` objects |
| `buttons` | No | List of action button objects |
| `testing` | No | Credentials table shown on the detail page |

Project links named `Documentation` point to GitHub Pages for public
repositories. Private repositories have no documentation link because they have
no public Pages site.

## Templates

`projects/index.html` renders the category filter chips and includes
`projects/_card.html` for each project. Every card starts with a full-width
16:10 preview banner holding two images: `image` with `image_alt` and
`image_dark` with `image_dark_alt`. Both are 960x600 with `object-fit: cover`,
`loading="lazy"` and `decoding="async"`. Previews are JPEG or PNG, or an animated
GIF where motion shows the project better; the file extension must match the
format. CSS shows the light image by default and the dark image under
`html[data-theme="dark"]`, so only one is visible at a time and no script
switches images. The chip script toggles cards using the
`data-categories` attribute and sets `aria-pressed`. A card is hidden on initial
render when none of its categories is in the default active set
(`mechanical-engineering`, `software-engineering`).

`projects/detail.html` renders the live embed when `url` is set and the preview
banner with the same two theme images otherwise. It shows status, reason, note,
links, features, tech tags, testing credentials and buttons. A missing slug
returns a rendered 404 page.

Both the card and the detail page render a `.status-indicator` with
`data-slug` (and `data-url`) around `.status-dot` and `.status-text`, starting at
`...`. Both pages load `static/js/status.js`. On load and every 30 seconds it
fetches `/projects/status` and paints each indicator: amber while checking, green
with `<latency> ms` when online, and red with `Offline` otherwise. It sets the
indicator's `title` and `aria-label` to the state, HTTP status and check time.

## Adding a Project

1. Add an entry to `PROJECTS` in `apps/data.py`.
2. Add the slug to `PROJECT_PRIORITY` when it needs a specific position.
3. Put light and dark 960x600 (16:10) preview images at
   `static/assets/images/projects/<slug>.<ext>` and
   `static/assets/images/projects/<slug>-dark.<ext>`, then set `image`,
   `image_alt`, `image_dark` and `image_dark_alt`. Every active project card
   requires all four.
4. Check `/projects/` and `/projects/info/<slug>/` in both light and dark themes,
   and `/projects/status`.
