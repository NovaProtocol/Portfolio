# About Blueprint

`apps/routes/about.py` serves the About Me page. The resume-like content that
used to sit on the home page lives here: About Me bio, Skills, Education,
Experience, Awards and Contact.

## Routes

| Route | Handler | Response |
| --- | --- | --- |
| `GET /about/` | `apps.routes.about.index` | `about/index.html` |

`GET /about` redirects to `/about/` through the router's trailing-slash
redirect.

## Template

`apps/about/templates/about/index.html` extends `apps/templates/base.html` and
uses the same shared shell, navbar, theme toggle, footer and backdrop hosts as
every other page. The template is registered through the `ChoiceLoader` in
`apps/templating.py`, and `url_for('about_blueprint.index')` resolves to
`/about/`.

The page is built from six `.scroll-section` sections:

| Section | `id` | `data-scene` | Separator |
| --- | --- | --- | --- |
| About Me | `about` | `about` | none, page intro |
| Skills | `skills` | `skills` | 02 Skills |
| Education | `education` | `education` | 03 Education |
| Experience | `experience` | `experience` | 04 Experience |
| Awards | `awards` | `awards` | 05 Awards |
| Contact | `contact` | `contact` | 06 Contact |

Each section declares `data-scene-index` and `data-scene-label` so
`static/js/scroll-background.js` builds one accent band per section and updates
the active scene metadata on scroll. The five bordered sections open with the
same full-width `.section-separator` solid block used on the home page.

The content is the existing resume-like copy:

- About Me: the DOST Scholar introduction.
- Skills: Mechanical Design, Programming Languages, Backend Development,
  Machine Learning, Deployment and Infrastructure, Electronics and Hardware,
  and Mobile, rendered through `tech_tag()`.
- Education: BS Mechanical Engineering at Southern Luzon State University
  (2021 - 2026) and STEM Strand at Sacred Heart College Lucena (2019 - 2021).
- Experience: Physical Plant Facilities Department, PTP Program
  (Mar 2024 - Apr 2024) and Freelance Software Developer (Aug 2025 - Nov 2025).
- Awards and Certifications: DOST Scholar, Academic Excellence Awardee, Dean's
  Lister and Safety Officer 2.
- Contact: Email, GitHub and LinkedIn buttons, the address in text from
  `contact_email`, and the shared copy-address control.

The Contact section is the target of `/about/#contact` links from the home page
hero and closing call to action. The header Contact panel from
`apps/templates/base.html` is available on this page as well, and
`static/js/contact.js` handles copy feedback.

## Backdrop, Theme and Reduced Motion

The page loads the shared backdrop and foreground hosts from
`apps/templates/_shell/base.html` and the same `static/js/scroll-background.js`
script as the home page. The continuous four-layer backdrop runs across all six
sections with the same per-section accent band clipping and synchronous
boundary alignment. Its scene accents come from the `[data-scene]` rules in
`static/src/input.css`: about info blue, skills warning amber, education
info/error violet, experience success green, awards warning/error orange and
contact primary/info cyan. Separator fills keep at least 4.5:1 contrast in dark
and light themes.

The theme toggle and `prefers-reduced-motion: reduce` behaviour are shared with
the rest of the site. Reduced motion renders the backdrop as a static frame at
progress 0.30 while the accent bands still clip at section boundaries, and the
separator blocks stay static.
