# Diffed

A gallery of design skills for AI coding agents. Every skill is given the same prompts as a run with no skill, and the site shows the two pages side by side, so you can see what the skill changes.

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
