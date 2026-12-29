# Diffed

Compare two websites made from the same prompt with and without a design Skill. [Run the Rust CLI with npx](cli/README.md#run-with-npx) using your normal Claude Code login. The [local 0.2.0 build](cli/README.md#build-from-source) adds one-command comparisons for local and public GitHub Skills. It scans exactly the staged files using embedded Bouncer before either session starts. Published 0.1.0 supports the bundled Skill only. The website and catalog ingestion tools below keep their separate scanner and setup.

Next.js 16, React 19 and Tailwind 4. Neon Postgres holds the data and Cloudflare R2 holds the designs. How it fits together: [docs/architecture.html](docs/architecture.html).

## Run it

```bash
npm install
cp .env.example .env.local   # then fill it in; each value is explained in the file
npm run dev                  # https://diffed.localhost
```

`npm run dev` uses [portless](https://www.npmjs.com/package/portless) for the address. To run without it: `npx next dev`.

For a new database, follow [drizzle/README.md](drizzle/README.md).

## Add a skill

From `/admin`, or:

```bash
npm run import-skill -- --url https://github.com/owner/repo/tree/main/skills/name --category Style
```

The skill is pinned to one commit. Its files are checked for signs of malware before anything is saved.

## Add a design

Designs are made by a clean Claude Code, with none of your own skills, memory or settings, so the skill is the only difference.

One-time setup:

```bash
CLAUDE_CONFIG_DIR=~/diffed-runs/config claude /login
npm --prefix ingest/template install
npx --prefix ingest/template playwright install chromium
```

Then, for each design:

```bash
# 1. Make it, in an empty folder outside any project. Leave out the skill folder for the plain design.
mkdir ~/diffed-runs/my-run
scripts/clean-run.sh ~/diffed-runs/my-run prompt.txt path/to/skill

# 2. Screenshot it, upload it and put it on the site. Add --dry to try it without uploading.
npm run ingest -- --example fintech --skill <id or plain> --src ~/diffed-runs/my-run/index.html
```

`clean-run.sh` uses `claude-opus-5-5`; set `DIFFED_MODEL` to change it. The prompt has to tell the model to save the page as `index.html`.

Make the plain design first. Compare designs only when the model and prompt are the same.

**Skill commands**, like `/polish`, change an existing design. Put the plain `index.html` in the folder first, write the command in `prompt.txt` as you'd type it, pass its arguments last, and ingest with `--command`:

```bash
scripts/clean-run.sh ~/diffed-runs/my-polish prompt.txt path/to/skill "polish index.html"
npm run ingest -- --example fintech --skill impeccable --command polish --src ~/diffed-runs/my-polish/index.html
```

### What gets checked

`clean-run.sh` saves a log and a record next to the work folder. Ingest reads them and stores the model, the exact prompt and the skill's commit with the design. It stops if:

- the skill files aren't an imported version of that skill
- more than one model worked on the design
- a command has no plain design by the same model to start from

For a design made another way, pass what's missing: `--model`, `--prompt <file>` and `--skill-dir <folder>`.

## Other scripts

| Command | What it does |
| --- | --- |
| `npm test` | Tests the malware check |
| `npm run lint` | Lints the code |
| `npm run scan-skill -- <folder>` | Checks a local skill folder for signs of malware |
| `npm run capture-full` | Adds whole-page screenshots to designs that lack one |
| `npm run db:generate`, `db:migrate` | Create and apply a database change |
| `npm run db:seed` | Loads the examples into a new database |

## Local paired smoke test

Apple Silicon macOS with sandbox-exec, Node 22 and npm dependencies. Install the browser once with `npx playwright install chromium --only-shell`. Use the two unmodified files from [Frontend Design at 41bbe19](https://github.com/anthropics/skills/tree/41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f/skills/frontend-design). The default folder is `~/diffed-runs/shootout/skills/frontend-design`. Override it with `--skill /path/to/frontend-design`. Both hashes and the scanner must pass.

```bash
npm test                    # offline event replay and negative cases
npm run pair                # offline SDK + simulated model + real Chromium
# Only after approving $2 for this pair and exporting ANTHROPIC_API_KEY
npm run pair -- --live --budget-usd 2
```

The offline fixture scripts the model's replies and usage. It exercises the actual SDK Skill tool and produces identical sample pages. It provides no design or billing evidence. Live mode asks Opus 4.6 for Hookbench in two fresh sessions in random order. Both get the same brief and only the Skill tool. Treatment additionally exposes and explicitly requests frontend-design. A matched tool call and successful result are required. No injection fallback.

Each attempt gets 180 seconds, three SDK turns (Skill expansion counts), two Messages requests, 40k estimated input and 8192 output tokens per request, and a $1 SDK budget. The parent counts tokens before forwarding and holds the only API key. At [standard rates](https://platform.claude.com/docs/en/about-claude/pricing), Opus 4.6 costs $5/M uncached input and $25/M output, or about $0.81 per attempt at those token limits. Estimates can differ from billing. Recheck prices before live use.

Inspect the printed `.pairs/<id>/manifest.json` and each arm's PNGs. Nonzero exit flags a failed comparison. Checks cover two commands, overflow, browser errors and Replay event at both sizes. Review clipping manually. Keep generated HTML private and untrusted. The CLI uses separate macOS sandbox profiles for the SDK (local gateway only) and offline Chromium. This is a local prototype for the pinned Skill only. Nothing is ingested or published.
