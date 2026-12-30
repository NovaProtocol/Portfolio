from __future__ import annotations

# Filter groups shown on the projects page. Each project lists the groups it
# belongs to; the page's chips toggle them and Gaming is off by default.
PROJECT_CATEGORIES: dict[str, str] = {
    "mechanical-engineering": "Mechanical Engineering",
    "software-engineering": "Software Engineering",
    "gaming": "Gaming",
}

# Categories selected when the page first loads (Gaming starts unchecked).
DEFAULT_CATEGORIES: list[str] = ["mechanical-engineering", "software-engineering"]

PROJECTS: dict[str, dict] = {
    "lawn-mower-control-panel": {
        "active": True,
        "categories": ["mechanical-engineering"],
        "title": "Automated Lawn Mower",
        "subtitle": "Mission planning and telemetry for an autonomous mower",
        "description": [
            "The software half of an undergraduate mechanical engineering thesis: the "
            "design and virtualised performance evaluation of a fully automated lawn "
            "mower with mission planning and a solar-powered docking station.",
            "For now the deliverable is the control panel: the machine itself is "
            "designed and its performance evaluated, but nothing has been built yet.",
            "It plans a cutting route across a surveyed field, measures what that route "
            "actually covers, and reports the machine's state while it works, the two "
            "devices, their batteries, the loads drawing on them, and the route being "
            "followed across a map. Field boundaries can be traced on the map and become "
            "fields the machine can be sent to.",
            "The telemetry is simulated and the panel says so on every page. The machine "
            "and its energy model are computed, not measured.",
        ],
        "tech": {
            "web": ["FastAPI", "Granian", "Docker", "Caddy", "Leaflet", "Bootstrap 4.6.2", "Cloudflare Tunnel"],
            "domain": [
                "Coverage path planning",
                "Six-wheel independent steering",
                "Rocker-bogie suspension",
                "LiFePO4 energy modelling",
            ],
        },
        "features": [
            "Five coverage strategies, linear sweep, contour spiral, inverse spiral, triangulation fill and strip partition, planned from a boundary and a cutting width",
            "Coverage measured by sweeping the cut corridor against the field: covered, missed, excess and overlap, with distance, rotation and mission time",
            "Routes kept on the field: every transition is checked, and re-routed along the boundary if it would cross ground that is not being cut",
            "A surveyed field, or one traced on the map, is planned and joined to the work rotation",
            "Two LiFePO4 packs: the array charges the station pack, and the station pack charges the machine when it is home",
            "Load built from the motors actually commanded on, so the pack drains by exactly what is drawing on it",
            "Runs in real time, so a machine moving at 1 m/s covers 1 m per second on the map",
        ],
        "status": "operational",
        "note": "Telemetry is simulated. Written for a thesis, not for a customer.",
        "reason": (
            "The thesis designed the machine; this is the part that shows whether the "
            "design works before anything is built. The interesting problem was the "
            "planning: covering a field without missing patches and without driving over "
            "the same ground twice, on shapes that are not rectangles. Measuring it "
            "rather than asserting it is what makes the comparison between the five "
            "strategies worth reading."
        ),
        "url": "https://mower.projectnova.download/",
        "github": "https://github.com/NovaProtocol/MowerPanel",
        "image": "assets/images/projects/lawn-mower-control-panel.jpg",
        "image_alt": "Automated Lawn Mower Docking Station in light theme showing the dock position map, pack state of charge, array output and station summary",
        "image_dark": "assets/images/projects/lawn-mower-control-panel-dark.jpg",
        "image_dark_alt": "Automated Lawn Mower Docking Station in dark theme showing the dock position map, pack state of charge, array output and station summary",
        "links": [],
        "buttons": [],
    },
    "gatekeeper": {
        "active": True,
        "categories": ["software-engineering"],
        "title": "GateKeeper",
        "subtitle": "Reverse-proxy gateway with per-path access rules",
        "description": [
            "One reverse proxy in front of every service in the stack, deciding per host and per path what a request is allowed to do. Rules are matched most-specific-first and can allow a request, refuse it, hold it behind a shared access code, or put a per-path password in front of it. Every decision is written to an audit log with the visitor's address, country, path, status and latency, so the gateway is also the only place that sees the whole stack at once.",
            "An admin panel manages routes, rule groups, access codes and custom pages while the gateway is running, with a backup code so the owner is never locked out. The access cookie is tamper-evident and every check validates it against the live database, so a code revoked in the panel is a hard kill switch everywhere it was used.",
        ],
        "tech": {
            "web": ["FastAPI", "Granian", "SQLAlchemy", "MySQL 8.4", "Docker", "Caddy", "PyJWT", "Cloudflare Tunnel"],
        },
        "features": [
            "Per-host, per-path routing with four outcomes: allow, refuse, shared access code, or a per-path password",
            "Most-specific-rule-wins dispatch across nested rule groups",
            "Audit log of every request: address, country, path, status, latency and the rule that matched",
            "Admin panel to manage routes, rule groups, codes and custom pages while running",
            "Custom ASCII-art or HTML pages served per host and path",
            "Backup code fallback for emergency access",
            "Warning detection over the audit trail",
        ],
        "status": "operational",
        "reason": (
            "The moment a domain goes live, bots start crawling it, scraping "
            "whatever they can and probing for unsecured endpoints. GateKeeper is the "
            "boundary: each path decides for itself whether a visitor is served, "
            "refused, or asked for a code, and the same log that answers \"who is "
            "this\" is the one that says whether anything went wrong overnight."
        ),
        "url": "https://gatekeeper.projectnova.download/",
        "github": "https://github.com/NovaProtocol/GateKeeper",
        "image": "assets/images/projects/gatekeeper.jpg",
        "image_alt": "GateKeeper management dashboard showing route, rule group and access code metrics with recent traffic and top pages",
        "image_dark": "assets/images/projects/gatekeeper-dark.jpg",
        "image_dark_alt": "GateKeeper management dashboard in dark theme showing route, rule group and access code metrics with recent traffic and top pages",
        "links": [
            {
                "name": "Documentation",
                "url": "https://novaprotocol.github.io/GateKeeper/",
                "icon": "fas fa-book",
            },
        ],
        "buttons": [],
    },
    "portfolio": {
        "active": True,
        "categories": ["software-engineering"],
        "title": "Portfolio",
        "subtitle": "Personal portfolio site",
        "description": [
            "This site. A FastAPI portfolio documenting every project in the stack, each with a detail page, tech tags, a live-site embed with online/offline status, and key features. Served by Granian (ASGI, 1 worker) in a Docker container, exposed through a Cloudflare tunnel and Caddy, with RequestID + SecurityHeaders middleware and structured errors.",
            "It doubles as the integration test for the rest of the ecosystem: protected by GateKeeper, so unauthenticated visitors are redirected to log in and sent back with a verified session, and project pages embed the other live apps directly, so you can solve problems in the sandbox, browse bills, or manage access codes without leaving the page.",
        ],
        "tech": {
            "web": ["FastAPI", "Granian", "Jinja2", "Docker", "Caddy", "Cloudflare Tunnel"],
        },
        "features": [
            "Project showcase with detail pages and tech tags",
            "GateKeeper integration for access control (wildcard gate)",
            "RequestIDMiddleware + structlog JSON + {error:{code,message,request_id}} envelope",
        ],
        "status": "operational",
        "reason": (
            "This site is the front door to everything else, and the proof that "
            "everything behind it actually works: real domains routed through "
            "Cloudflare Tunnel without needing a public IP, containers wired securely "
            "inside Docker networks, and a GateKeeper-protected stack running in "
            "production."
        ),
        "url": "https://portfolio.projectnova.download/",
        "github": "https://github.com/NovaProtocol/Portfolio",
        "image": "assets/images/projects/portfolio.jpg",
        "image_alt": "Portfolio home page in light theme with the introduction, a terminal code demo, the illustrated mascot and a Talk to this guy chat button",
        "image_dark": "assets/images/projects/portfolio-dark.jpg",
        "image_dark_alt": "Portfolio home page in dark theme with the introduction, a Dockerfile code demo, the illustrated mascot and a Talk to this guy chat button",
        "links": [
            {
                "name": "Documentation",
                "url": "https://novaprotocol.github.io/Portfolio/",
                "icon": "fas fa-book",
            },
        ],
        "buttons": [],
    },
    "water-billing-system": {
        "active": True,
        "categories": ["software-engineering"],
        "title": "Water Billing System",
        "subtitle": "Utility billing for a water service provider",
        "description": [
            "A Utility CIS (Customer Information System) for water billing, built for Cotta Realty & Development Corporation and used by tenants across their subdivisions in Quezon, Philippines. It runs the whole cycle in one platform: meter reading, bill generation, payments, and receipts, with dedicated portals for tenants, meter readers, and the billing office.",
            "Meter readers carry a React Native app that works offline. Each meter has an NFC tag, and readers tap the meter to open the customer record, enter the reading, and the app queues everything on the phone until connectivity returns. The tag's security key derives on-device from the chip's factory ID, so it never crosses the network, and the system catches tampered or duplicated tags.",
            "Readings generate bills automatically against a five-tier progressive tariff with late penalties. Tenants pay through 22 methods: GCash, Maya, cards, bank debits, over-the-counter, and QRPh. The platform reconciles every payment with the gateway automatically, so the billing office doesn't settle transactions by hand. A waterfall rule applies money to the oldest unpaid bill first, carries overpayments forward as credit, and lets one receipt cover several bills.",
            "The platform runs as 11 Docker containers with the API sealed off from the public internet. The API and portals are async FastAPI services on Granian, built for throughput, and each role only reaches the part of the API it needs. On startup, the system audits its own database schema against the code and repairs drift automatically, so it stays healthy between deployments.",
            "Project Note: this is a live demo of the full system, hosted on a low-end server to stay affordable. The live site shows the features, not the real performance headroom. You can log in with the given demo credentials and explore.",
        ],
        "tech": {
            "web": [
                "FastAPI",
                "SQLAlchemy",
                "MySQL 8.4",
                "Caddy",
                "Granian",
                "Xendit API",
                "Cloudflare Tunnel",
                "Docker",
            ],
            "mobile": ["React Native", "Expo", "TypeScript", "NFC (NTAG215)", "SQLite"],
        },
        "features": [
            "Async FastAPI API and portals on Granian, built for throughput under load",
            "Role-scoped API: each portal and app only reaches the endpoints its users need",
            "Offline-first React Native meter reading app with tamper-proof NFC meter tags",
            "22 payment methods via Xendit, with automatic reconciliation and reversal handling",
            "Automatic billing from a 5-tier progressive tariff with late penalties and waterfall payments",
            "11 Docker containers across 6 isolated networks, API unreachable from the public internet",
            "Startup database self-heal: schema audited against the code, drift fixed automatically",
            "Strict environment validation: the system refuses to boot with missing required settings",
            "4 authentication layers for staff, tenants, internal services, and per-path gateway rules",
            "Full technical documentation with API reference (MkDocs)",
        ],
        "status": "operational",
        "note": "Ongoing: built for a live utility client",
        "reason": (
            "Utility billing handles some of the most sensitive data there is: "
            "customer identities, meter records, payments. This project proves I can "
            "build that properly: customer data sealed in internal networks, granular "
            "staff permissions, signed sessions, a full audit trail, and payment "
            "reconciliation that can be traced end to end."
        ),
        "url": "https://water-billing-system.projectnova.download/",
        "github": "https://github.com/NovaProtocol/WaterBillingSystem",
        "image": "assets/images/water-billing-system/water-billing-system-preview.png",
        "image_alt": "Water Billing System customer portal showing customer number 1 Domingo Gonzales, account details, meter readings and a Bill Summary with total due 767.50 and a Pay Online button",
        "image_dark": "assets/images/water-billing-system/water-billing-system-preview-dark.jpg",
        "image_dark_alt": "Water Billing System staff Manage Customers page with the customer table, balances, active status and edit and deactivate actions",
        "links": [
            {
                "name": "Staff Site",
                "url": "https://water-billing-system.projectnova.download/staff/",
                "icon": "fas fa-user-tie",
            },
            {
                "name": "Dev Site",
                "url": "https://water-billing-system.projectnova.download/developer/",
                "icon": "fas fa-code-branch",
            },
            {
                "name": "Documentation",
                "url": "https://novaprotocol.github.io/WaterBillingSystem/",
                "icon": "fas fa-book",
            },
            {
                "name": "phpMyAdmin",
                "url": "https://water-billing-system.projectnova.download/phpmyadmin/",
                "icon": "fas fa-database",
            },
        ],
        "testing": {
            "staff": {
                "username": "superuser",
                "password": "superuser",
            },
            "customer": {
                "account_number": "1 to 10000",
                "registered_name": "Not needed (DEBUG mode)",
                "last_receipt_number": "Not needed (DEBUG mode)",
            },
        },
        "buttons": [],
    },
    "mle-review": {
        "active": True,
        "categories": ["mechanical-engineering"],
        "title": "MELE Review",
        "subtitle": "Board exam reviewer for the Mechanical Engineering Licensure Exam",
        "description": [
            "A self-hosted practice site for the Mechanical Engineering Licensure Exam. Upload past-board-exam PDFs as question sources, and the platform turns them into a searchable question bank: filter by answered/unanswered/flagged, search across question text and choices, reveal the correct answer with green/red feedback, and flag questions for review.",
            "Each question carries a notebook-style solution editor. Build solutions from blocks: constants with unit autosuggestion, MathQuill formula blocks, and answer blocks. Hitting Run evaluates the formulas top-to-bottom with a unit-aware solver, auto-solves single-variable equations by binary search, and normalizes metric/English conventions. Solutions persist per question and render read-only for anyone, while a write-access password lets the owner edit and upload.",
        ],
        "tech": {
            "web": [
                "FastAPI",
                "Granian",
                "SQLAlchemy",
                "MySQL 8.4",
                "Caddy",
                "Docker",
                "Cloudflare Tunnel",
                "itsdangerous",
            ],
            "lib": ["MathQuill", "math.js"],
        },
        "features": [
            "PDF question sources with per-question banks, search, filter, and pagination",
            "Answer reveal with green/red feedback and flag-for-review",
            "Notebook-style solution editor: constants, formula blocks, and answer blocks",
            "Unit-aware solver with unit autosuggestion, binary-search solving, and metric/English conventions",
            "Read-only solution view for everyone; password-protected write mode for editing",
            "GateKeeper-protected access behind a Cloudflare tunnel",
        ],
        "status": "in progress",
        "reason": (
            "The MELE board exam is make-or-break, and past papers deserve a "
            "better practice tool than a stack of PDFs. This project turns those "
            "papers into a searchable question bank and proves I can build a "
            "browser-based math solver that handles real engineering equations "
            "with units, not just toy examples."
        ),
        "url": "https://melereview.projectnova.download/",
        "github": "https://github.com/NovaProtocol/MELEReviewSite",
        "image": "assets/images/projects/mle-review.jpg",
        "image_alt": "MELE Review workspace showing a seeded algebra question with multiple choice answers and a solution editor",
        "image_dark": "assets/images/projects/mle-review-dark.jpg",
        "image_dark_alt": "MELE Review workspace in dark theme showing a seeded algebra question with multiple choice answers and a solution editor",
        "links": [
            {
                "name": "Documentation",
                "url": "https://novaprotocol.github.io/MELEReviewSite/",
                "icon": "fas fa-book",
            },
        ],
        "buttons": [],
    },
    "practiceforge": {
        "active": True,
        "categories": ["software-engineering"],
        "title": "PracticeForge",
        "subtitle": "Self-hosted Python practice sandbox",
        "description": [
            "A self-hosted platform for practicing Python programming problems. Browse a problem library with images and tags, track progress per problem, and submit solutions in the browser. Problems and submissions live in MySQL, and a separate executor container runs every submission in isolation.",
            "Each submission executes in its own hardened sandbox: no network access, a read-only filesystem, no secrets inherited from the host, and hard memory, CPU, and process limits enforced on the whole process tree. If the sandbox fails to start, the submission is marked failed rather than ever running unsandboxed.",
            "I built it to learn process isolation and sandboxing. It served that purpose well, and it's not actively used anymore.",
        ],
        "status": "halted",
        "status_reason": "Lack of Productive Use: it's cool, but there are over 100 LeetCode clones that function way better.",
        "reason": (
            "Built to learn what it actually takes to run untrusted code safely: "
            "namespaces, resource limits, and process isolation. The sandboxing "
            "worked exactly as intended; the use case just didn't outlive the "
            "learning."
        ),
        "tech": {
            "web": ["Flask", "Gunicorn", "MySQL 8.4", "Docker", "Bubblewrap", "Cloudflare Tunnel"],
        },
        "features": [
            "Problem library with images, tags, and hidden judge test cases",
            "Sandboxed solution judging via bubblewrap with hard rlimits (1GB memory, 25s CPU, 64 processes)",
            "Background execution queue in MySQL, polled by a dedicated executor container",
            "GateKeeper-protected frontend with per-problem progress tracking",
            "phpMyAdmin for database management",
        ],
        "url": "https://practiceforge.projectnova.download/",
        "github": "https://github.com/NovaProtocol/PracticeForge",
        "image": "assets/images/projects/practiceforge.jpg",
        "image_alt": "PracticeForge problem A. Bear and Prime 100 in light theme with the rendered problem statement and a Python solution editor",
        "image_dark": "assets/images/projects/practiceforge-dark.jpg",
        "image_dark_alt": "PracticeForge problem A. Bear and Prime 100 in dark theme with the rendered problem statement and a Python solution editor",
        "links": [
            {
                "name": "Documentation",
                "url": "https://novaprotocol.github.io/PracticeForge/",
                "icon": "fas fa-book",
            },
        ],
        "buttons": [],
    },
    # Intentionally public. SVG embeds carry no cookies because GitHub has no cookie jar and a gate would break them.
    "novaprotocol": {
        "active": True,
        "categories": ["software-engineering"],
        "title": "NovaProtocol",
        "title_prefix": "https://github.com/",
        "subtitle": "Dynamic GitHub profile asset server",
        "description": [
            "A public asset server that produces the dynamic SVG badges and animations embedded in my GitHub profile README. Visit my profile and every graphic you see (the name badge, skills list, and the animated console session) is a live SVG served by this app, rendered fresh on every page load.",
            "Each endpoint generates hand-crafted SVG output from custom Python utilities. The console session simulates a boot-up sequence with typing effects, per-line scroll, and color-coded output. Skills badges render multi-color blocks at proportional widths. The name badge combines typography and layout into a single formatted SVG header.",
            "It is intentionally public with no authentication layer: GitHub loads these images as embedded content, and embedders have no cookie jar, so a GateKeeper forward-auth gate would break the very thing the project was built for. The stack stays deliberately small: one FastAPI app, one Caddy proxy, one container.",
        ],
        "tech": {
            "web": ["FastAPI", "Granian", "Caddy", "Docker", "Cloudflare Tunnel"],
            "lib": ["svgwrite"],
        },
        "features": [
            "Hand-crafted SVG generation with no templates: every badge is pure Python output",
            "Animated console session with typing effects, scrolling, and color-coded terminal output",
            "Multi-color skills badges with padded blocks and percentage-based progress bars",
            "Intentionally public (no auth gate) since GitHub embedders have no session",
            "Test suite covering route cache headers, SVG structure, and edge cases",
        ],
        "status": "operational",
        "reason": (
            "GitHub profile pages are static by default. NovaProtocol turns mine "
            "into a live window: the SVG endpoints regenerate on every request, so I "
            "can update my skills, add new badges, or change the console animation "
            "without touching the README. It is the only intentionally public service "
            "in my stack, and the one visitors see first, before they even know the "
            "rest of the ecosystem exists."
        ),
        "url": "https://github.projectnova.download/test",
        "github": "https://github.com/NovaProtocol/NovaProtocol",
        "image": "assets/images/projects/novaprotocol.jpg",
        "image_alt": "NovaProtocol live profile assets page showing the rendered NOVA ASCII name badge, skills summary and console terminal SVG panels",
        "image_dark": "assets/images/projects/novaprotocol-dark.jpg",
        "image_dark_alt": "NovaProtocol live profile assets page scrolled to the rendered skills project list and console status SVG panels",
        "links": [
            {
                "name": "Documentation",
                "url": "https://novaprotocol.github.io/NovaProtocol/",
                "icon": "fas fa-book",
            },
        ],
        "buttons": [],
    },
    "host-dashboard": {
        "active": True,
        "categories": ["software-engineering"],
        # The key stays `host-dashboard` so the published URL keeps working; the
        # name the reader sees is Homelab, because what is worth showing off is
        # the machine, and the dashboard is how you look at it.
        "title": "Homelab",
        "title_prefix": "",
        "subtitle": "A self-hosted server running every project on this site",
        "description": [
            "One machine runs everything on this site: seven applications, each in its own Compose stack, behind a single Cloudflare Tunnel that terminates TLS and routes by hostname. Every service is containerised, and every one of them is reachable only through a reverse proxy that applies per-host and per-path rules.",
            "A dashboard watches the machine itself: processor load per core, memory and swap, disk throughput and capacity, network per interface, GPU utilisation with its VRAM, clocks and power draw, and every temperature and fan speed the board reports. It also lists what is running, grouped by environment and Compose stack, with per-container CPU, memory, uptime, network and disk.",
            "Every reading is recorded on four cadences for a rolling 24 hours, so it answers \"what spiked overnight\" and not only \"what is happening now\". Each measurement gets a page of its own with a zoomable 24-hour chart, and the reader is told whether anything looks wrong before being shown a number: a plain sentence, then the figures that confirm it.",
            "The stack reads the host directly. It runs on the machine it measures, so there is no agent, no exported metrics endpoint and no credentials to manage: it opens the kernel's own files and reads what the kernel already knows. Hardware identity comes the same way, including the installed memory modules from the firmware's SMBIOS table.",
            "An assistant answers questions about the host in plain language, running as its own container against a locally served model. It is deliberately outside the dashboard process, so a slow model never blocks a page.",
        ],
        "tech": {
            "web": ["FastAPI", "Granian", "SQLAlchemy", "MySQL 8.4", "Docker", "Caddy", "Cloudflare Tunnel"],
            "hardware": ["/proc", "/sys", "SMBIOS", "amdgpu", "hwmon"],
        },
        "features": [
            "Seven applications, each containerised, on one self-hosted server behind a single Cloudflare Tunnel",
            "Per-host and per-path access rules with signed sessions and an audit log of every request",
            "Direct host reads from /proc and /sys: no agent, no exported metrics, no credentials",
            "Per-core CPU, memory, swap, disk I/O, per-interface network, GPU and thermals",
            "Four collection cadences with a rolling 24-hour window and automatic retention",
            "A zoomable history page per measurement, with a plain-language verdict above the numbers",
            "Container inventory across every Docker environment, grouped by Compose stack",
            "Memory modules and board identity read from the firmware's own SMBIOS table",
            "A public read-only copy that serves every page and refuses every write",
            "Local LLM assistant in its own container for natural-language questions",
        ],
        "status": "operational",
        "reason": (
            "Everything else here runs on one machine, and it was a black box. A "
            "slow page could be a busy processor, a full disk, a thermal limit or a "
            "container spinning, and the only way to tell was to go and look. This "
            "is the thing that looks, continuously, and keeps the last day of what "
            "it saw. It also turned out to be the clearest way to show how the rest "
            "of the site is put together."
        ),
        "url": "https://homelab.projectnova.download/",
        "github": "https://github.com/NovaProtocol/ServerDashboard",
        "image": "assets/images/projects/host-dashboard.jpg",
        "image_alt": "Homelab host overview dashboard in light theme with live processor, memory, GPU and network telemetry cards, processor core bars, network throughput and temperature charts",
        "image_dark": "assets/images/projects/host-dashboard-dark.jpg",
        "image_dark_alt": "Homelab host overview dashboard in dark theme with live processor, memory, GPU and network telemetry cards, processor core bars, network throughput and temperature charts",
        "links": [],
        "buttons": [],
    },
    "factorio-server": {
        "active": True,
        "categories": ["gaming"],
        "title": "Factorio Multi Server",
        "subtitle": "Six Factorio servers, one factory",
        "description": [
            "Space Age played as a fleet: a dedicated server per planet and one for space, "
            "started, saved and stopped from a single page.",
            "A player's body stays on the planet it is on. Joining that server puts them in it, "
            "and joining another drops them into the game's remote view, where they can look and "
            "place ghosts. Research levels, cargo pods and platform requests travel between the "
            "servers, so six planets still play like one factory.",
            "The manager is one Go binary that runs every game process inside itself. A small Lua "
            "mod inside each game does the talking, and it uses no script commands, so a save "
            "keeps its achievements.",
        ],
        "tech": {
            "web": ["Go", "React", "Docker"],
            "lib": ["Lua", "Factorio Mod API"],
        },
        "features": [
            "Six servers in one container: nauvis, vulcanus, fulgora, gleba, aquilo and the space platforms",
            "Bodies stay where they are, and another planet opens in remote view",
            "Research, cargo pods and platform requests shared across the fleet",
            "One save archive per fleet, with the ledger of what was in transit",
            "Live pages for research, planets, platforms and players",
            "A solo world converts to a full fleet in one click",
        ],
        "status": "operational",
        "github": "https://github.com/NovaProtocol/factorio-manager",
        "image": "assets/images/factorio-server/fleet-status.png",
        "image_alt": "Factorio Multi Server manager showing the autosave45 profile status and seven running fleet servers",
        "image_dark": "assets/images/factorio-server/fleet-status-dark.jpg",
        "image_dark_alt": "Factorio Multi Server manager showing the runtime planets view with fleet server state and memory use",
        "links": [
            {
                "name": "Documentation",
                "url": "https://novaprotocol.github.io/factorio-manager/",
                "icon": "fas fa-book",
            },
            {
                "name": "Server Connector Mod",
                "url": "https://github.com/NovaProtocol/server-connector-mod",
                "icon": "fas fa-puzzle-piece",
            },
        ],
        "buttons": [],
    },
    "snake": {
        "active": True,
        "categories": ["software-engineering", "gaming"],
        "title": "AI Snake",
        "subtitle": "Reinforcement learning you can watch, in a browser tab",
        "description": [
            "A snake game whose player is a neural network you build yourself. You wire the "
            "layers on a canvas, write what the snake should be rewarded for, and it learns "
            "by playing in your browser. Nothing is trained on the server.",
            "The point is the reward program. Eating, dying, open space and distance to the "
            "food are blocks you drag in and connect, and the snake learns whatever you "
            "describe, including the wrong thing. Getting a reward function right is the "
            "part of reinforcement learning that is hard to teach and easy to feel when the "
            "snake does something stupid because of a term you wrote.",
            "Models are scored on ticks spent per block of length gained, on a fixed seed, "
            "so a faster learner ranks above one that only survives. The front page plays "
            "the current best model.",
        ],
        "tech": {
            "web": [
                "React",
                "TypeScript",
                "FastAPI",
                "Granian",
                "SQLAlchemy",
                "MySQL 8.4",
                "Docker",
                "Caddy",
                "Cloudflare Tunnel",
            ],
            "domain": [
                "jax-js",
                "Reinforcement learning",
                "REINFORCE with Adam",
                "Web Workers",
                "ONNX Runtime",
            ],
        },
        "features": [
            "Build the network as a graph: convolution, pooling, dense and activation blocks, connected on a canvas",
            "Write the loss as a reward program: typed blocks for eating, dying, open space and distance, with a live value range",
            "Training runs in your browser on jax-js, spread across a pool of workers, one lane per CPU core",
            "Watch every lane at once on one board, each in its own colour, or step back through a finished episode tick by tick",
            "Scored on a fixed board by ticks per block gained, so models are ranked on how fast they learn rather than how lucky they got",
        ],
        "status": "operational",
        "note": "Training runs in the browser. The server only compiles and scores.",
        "reason": (
            "Reinforcement learning is usually taught with a fixed environment and a hidden "
            "loss function. Exposing the loss as blocks makes the failure modes visible: a "
            "snake that circles forever because you never charged it for time, or one that "
            "dies immediately because dying was cheaper than living. Running the training "
            "in the browser keeps it free to host and makes the loop fast enough to iterate "
            "on a reward function in minutes."
        ),
        "url": "https://snake.projectnova.download/",
        "github": "https://github.com/NovaProtocol/snake",
        "image": "assets/images/projects/snake.gif",
        "image_alt": "The Snake landing page with a trained neural network playing live on a gridded board, model SEED-EXTRAS-FOCUS, its ticks-per-block score, and the current episode shown beside it",
        "image_dark": "assets/images/projects/snake-dark.gif",
        "image_dark_alt": "The Snake landing page showing a later live episode of the model SEED-EXTRAS-FOCUS playing on the board, with its evaluation score and episode counter beside it",
        "links": [
            {
                "name": "Documentation",
                "url": "https://novaprotocol.github.io/snake/",
                "icon": "fas fa-book",
            },
        ],
        "buttons": [],
    },
}

# Invisible ordering weight for the projects page: higher = nearer the top.
# Not rendered, the route sorts by it so cheap/infra projects sink and the
# flagship work leads.
PROJECT_PRIORITY: dict[str, int] = {
    "water-billing-system": 100,
    "gatekeeper": 95,
    "host-dashboard": 90,
    "lawn-mower-control-panel": 85,
    "factorio-server": 80,
    "snake": 75,
    "mle-review": 70,
    "practiceforge": 60,
    "novaprotocol": 50,
    "portfolio": 40,
}
