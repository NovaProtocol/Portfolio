# Portfolio

The site that presents the rest of the work. One page per project, a resume built from the same
data, and a login gate in front of both.

## What is on it

Each project gets a card, then a detail page: what it does, the tech tags, the live site in a
frame with a status check, and a link to the repository.

The resume comes from `data/default_resume.json` and is the generic one, the version to bring to
a job fair where you do not know who is reading. `data/overwrite_resume.json` holds named
resumes, each carrying only what it changes: a headline, a summary, and the projects worth
leading with. Everything else is inherited, so the two cannot disagree.

GateKeeper fronts the whole site, the same as the projects it links to.

## Running it

```bash
# env comes from the shell, there is no .env file (see .env.example for the list)
export DEPLOYMENT_TYPE=DEBUG
docker compose up -d --build
```

Caddy publishes the port named in `.env.example`.

## Adding a project

Add an entry to `PROJECTS` in `apps/data.py` with the description, the demo link and the
repository link. The layout is shared, so a new entry needs no template work.

## Documentation

The stack serves the MkDocs site at `/documentation/`; the sources are in
[`documentation/docs`](documentation/docs).

## License

All rights reserved. See [LICENSE](LICENSE).
