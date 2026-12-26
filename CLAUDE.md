@AGENTS.md

# Diffed

A gallery of design skills (Claude Code skills like Impeccable, Unslop): every skill is run on the same example prompts (fintech, devtools, ai-landing, productivity), and the site shows the outputs side by side against the plain, no-skill design ("diffed").

## Stack
- Next.js 16 (App Router, Turbopack), React 19, Tailwind 4. Read `node_modules/next/dist/docs/` before relying on memory, per AGENTS.md.
- Neon Postgres via Drizzle (`src/db/schema.ts`, migrations in `drizzle/`, see `drizzle/README.md`). Three roles: reader (`DATABASE_URL`, site), writer (`DATABASE_URL_WRITER`, /admin actions), owner (`DATABASE_URL_ADMIN`, scripts only).
- Cloudflare R2 bucket for outputs: `runs/<hash>/`, `skill-files/<blobSha>`, `publisher-logos/`.
- `/admin` (password login) imports skills from GitHub, adds commands, uploads runs. `scripts/ingest.ts` builds runs locally from `ingest/template` (Vite scaffold + screenshot).
- Architecture drawing and decision log: `docs/architecture.html`.

## Routes
`/` hero deck · `/skills` catalog · `/s/[skill]` skill page · `/o/...` output · `/mat` cutting mat · `/admin` panel · `/api` revalidate.

## Where it stands (moved from another computer on 2026-12-04)
- Work is on branch `iteration-1`. Last real commit: "Read public pages from Neon, show publisher and install stats". The next commit holds work that was never committed on the old machine: per-commit skill files in R2, skill commands (e.g. /polish, /bolder) with before/after runs, publisher logos, `createdAt` ordering, migrations 0003–0006.
- Neon has all 8 migrations applied (0000–0007).
- `backup/` (gitignored) holds a JSON dump of every Neon table and a full mirror of the R2 bucket from the move date.
- The nine mock skills and their placeholder screenshots were removed on 2026-12-25. Copies are in `backup/` (`neon-2026-12-25-before-mock-removal.json`, `mock-screenshots/`); the screenshots are third-party work, so never commit them.
- `npm run dev` uses `portless` (installed, proxy runs at boot): the site is https://diffed.localhost. `SITE_URL` points there; the scripts trust its certificate via `NODE_OPTIONS=--use-system-ca`.
- Generating designs: `scripts/clean-run.sh` runs Claude Code with nothing from the account (safe mode, separate config in `~/diffed-runs/config`, no bundled skills, no MCP), with or without a skill. Then `npm run ingest -- ... --src <dir>/index.html`; it reads the model from `<dir>.log.jsonl` and the prompt and skill files from `<dir>.run.json`, both saved by `clean-run.sh`, and stops if the files aren't an imported version of the skill. For a design with no such files, pass `--model`, `--prompt` and `--skill-dir`. Runs store `model`, `prompt` and `skillCommit`; null means unknown. Fintech plain and Impeccable were regenerated this way on 2026-12-06; the older pair is in run history.
- Skills are checked for malware signs (`src/lib/skills/scan.ts`) before an import saves anything and before `clean-run.sh` runs one. `npm run scan-skill -- <folder>` checks a local folder; `npm test` covers the rules.
- Each run has `poster.jpg` (first screen) and `full.jpg` (whole page, used by the synced Commands comparison). `npm run capture-full` adds `full.jpg` to runs that lack one.
