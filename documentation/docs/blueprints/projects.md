# Projects Blueprint

`apps/routes/projects.py` defines the catalog router with the prefix
`/projects`.

## Routes

| Route | Handler | Response |
| --- | --- | --- |
| `GET /projects/` | `apps.routes.projects.index` | `projects/index.html` with active projects |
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
`loading="lazy"` and `decoding="async"`. CSS shows the light image by default
and the dark image under `html[data-theme="dark"]`, so only one is visible at a
time and no script switches images. The chip script toggles cards using the
`data-categories` attribute and sets `aria-pressed`.

`projects/detail.html` renders the live embed when `url` is set and the preview
banner with the same two theme images otherwise. It shows status, reason, note,
links, features, tech tags, testing credentials and buttons. A missing slug
returns a rendered 404 page.

## Adding a Project

1. Add an entry to `PROJECTS` in `apps/data.py`.
2. Add the slug to `PROJECT_PRIORITY` when it needs a specific position.
3. Put light and dark 960x600 (16:10) preview images at
   `static/assets/images/projects/<slug>.jpg` and
   `static/assets/images/projects/<slug>-dark.jpg`, then set `image`,
   `image_alt`, `image_dark` and `image_dark_alt`. Every active project card
   requires all four.
4. Check `/projects/` and `/projects/info/<slug>/` in both light and dark themes.
