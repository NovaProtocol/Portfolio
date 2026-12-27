# Resume Blueprint

`apps/routes/resume.py` defines the resume router with the prefix `/resume`.
The resume is built from JSON data and rendered as two printable A4 pages.

## Routes

| Route | Handler | Query parameters | Response |
| --- | --- | --- | --- |
| `GET /resume/` | `apps.routes.resume.index` | `resume=<name>` | Resume hub with selector and two page frames |
| `GET /resume/view` | `apps.routes.resume.view` | `resume=<name>`, `page=1` or `2`, `redact=1` | Combined document or one page |

`resume` defaults to `Generic`. An unknown or empty name falls back to
`Generic`. `page` other than 1 or 2 returns 404.

`variant` and `theme` are older parameter names. They are accepted and ignored
so old links still render.

## Data Files

`data/default_resume.json` holds the base resume. `data/overwrite_resume.json`
holds a list of named resumes. Each entry has a `resume_name`, an `overwrites`
object, and optional `label` and `blurb` fields.

```json
[
  {
    "resume_name": "Example",
    "overwrites": {
      "headline": "Example headline",
      "projects": ["Project One", "Project Two"]
    }
  }
]
```

Both files are read once at import by `_load_resumes()`. A missing or invalid
file is logged and the app falls back to an empty or partial resume instead of
failing to start.

### Merge Rules

- `_deep_merge` merges dictionaries recursively. An override changes only the
  nested keys it names.
- Lists are replaced, not concatenated. A shorter `projects` list is a deliberate
  choice about what to show.
- `projects` in an override lists project names. `_expand_projects` replaces the
  names with entries from the default resume's project list or
  `reserve_projects`.
- `reserve_projects` is a second list in the default. It joins the pool that
  named resumes can select from, but it does not appear on Generic.
- `skill_order` lists skill category names. `_order_skills` places the named
  categories in that order and appends any unmentioned categories in their
  original order. It reorders and does not drop categories.
- The served list is Generic followed by each override in file order.

`load_resume(name)` returns the resolved dictionary for one resume. The
`tools/resume_fit.py` script imports it so its measurements use the same
content the site serves.

## Templates

| Template | Used for | Purpose |
| --- | --- | --- |
| `resume/index.html` | `/resume/` | Hub with resume selector, print controls, redaction toggle and two iframes |
| `resume/view.html` | `/resume/view` | Combined two-page document |
| `resume/page1.html` | `/resume/view?page=1` | Page 1 document |
| `resume/page2.html` | `/resume/view?page=2` | Page 2 document |
| `resume/_page1_body.html` | Included by page 1 and view | Page 1 content |
| `resume/_page2_body.html` | Included by page 2 and view | Page 2 content |
| `resume/_resume_css.html` | Included by all page templates | Shared layout and print rules |
| `resume/_theme.html` | Included by all page templates | Colors and typography |
| `resume/_redact_cover.html` | Included when `redact=1` | Replaces marked text before printing |

The print templates are standalone HTML documents and do not extend
`apps/templates/base.html`. The shared styles live in one partial so the two
pages and the combined view cannot drift.

## Redaction

Personal fields can wrap content in `<redact>...</redact>`. An optional
`<redact-only>...</redact-only>` tag supplies a label shown when the value is
covered.

```json
{
  "name": "<redact>Example Name</redact><redact-only> - Name</redact-only>"
}
```

- The `redact` filter turns the tags into `.redactable` and `.redact-only`
  spans. Other text is escaped.
- `.redact-on .redactable` paints a bar over the text on screen without
  changing the line width.
- `_strip_redact` returns the plain text for attributes such as `href`, and
  `redact_marked` adds the redaction class to marked image paths.
- `redact=1` starts the page with redaction on. Before printing,
  `__coverRedactions()` in `_redact_cover.html` measures each marked run and
  replaces it with an empty block, so the printed PDF does not contain the
  hidden characters.

The resume hub adds or removes `redact-on` on each same-origin frame and loads
the print frame with `redact=1`.

## Adding a Resume

Add one object to `data/overwrite_resume.json` with a `resume_name` and the keys
that differ from the default. It appears in the selector with no code change.

```bash
python tools/resume_fit.py --resume all
```

Restart the app after editing either JSON file.
