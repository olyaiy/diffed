# Diffed

Compare two websites generated from the same prompt by two fresh Claude Code sessions. Only one uses your selected Skill. Anthropic’s Frontend Design is bundled.

This README describes 0.2.0. The older 0.1.0 package only accepts the bundled Skill and predates embedded scanning.

## Requirements

Apple Silicon macOS, npm and Anthropic’s signed native Claude Code 2.1.358. Live generation uses your default Claude Max login with usage credits disabled. The adapter checks the exact Claude Code version before generation.

## Try it

```sh
npx diffed-evals check --offline
npx diffed-evals check
npx diffed-evals --skill frontend-design --prompt "Build a coffee shop homepage"
```

The first check uses scripted responses. The second verifies your plan without sending a generation prompt. The last command sends your prompt to Anthropic twice and consumes included usage. Do not include secrets.

Diffed saves prompts, HTML and experiment records under `~/diffed-runs/pairs`. The local viewer opens both pages in separate sandboxed frames with inline JavaScript enabled. Keep viewer URLs private.

Use `--json` for structured progress, `--no-viewer` for files only, or `--help` for recovery and viewer commands. A single comparison illustrates possible differences without establishing which design is better.

## Generation settings

Both sessions use the same settings. Retries reuse the original values. Earlier records keep scripts disabled.

| Option | Default | Supported |
| --- | --- | --- |
| `--model` | `claude-opus-4-6` | Opus 4.6 or `claude-sonnet-4-6` |
| `--effort` | `medium` | low, medium, high |
| `--timeout` | Off | 1–7200 per generation, excluding setup |
| `--max-turns` | 50 | 3–64 |
| `--max-output-tokens` | 64000 | 1024–64000 per response |
| `--javascript` | on | `--no-javascript` requests static HTML and prevents scripts from running |

Use Ctrl-C to stop a run. Without `--timeout`, generation has no overall time limit. Setup and network inactivity timeouts still apply. The limits are ceilings. Claude can finish earlier. Diffed still permits only one native Skill invocation and no other tools. Pages are limited to 1 MiB. Inline scripts run in sandboxed frames without same-origin access, popups or form submissions. This browser sandbox does not guarantee complete network isolation or prevent resource exhaustion. Use static mode for unfamiliar content and avoid entering sensitive data.

## Test a custom Skill

Use a local directory, a public GitHub folder, a link to `SKILL.md` on GitHub, or a public repository URL if the file is at its root. Use `./frontend-design` to select a local folder instead of the bundled name. A passing Skill takes one command.

```sh
npx diffed-evals --skill ./zine-style --prompt "Build a poster shop"
npx diffed-evals --skill https://github.com/anthropics/skills/tree/main/skills/frontend-design --prompt "Build a poster shop"
```

Diffed scans an immutable copy with the built-in Bouncer library before either session starts. The bundled Skill includes `SKILL.md` and its license. **Custom Skills contribute only SKILL.md.** Scripts, assets and other siblings are ignored and unscanned. The scan runs locally without a Bouncer install, account, watcher or network call. Only use instructions you are comfortable sharing with Claude. A pass cannot establish that a Skill or its repository is safe.

`inspect` is optional and needs no Claude Code installation or login. It prints the local path or pinned GitHub commit and file link, findings and two separate digests. It never grants approval.

```sh
npx diffed-evals inspect --skill ./zine-style --offline
npx diffed-evals inspect --skill https://github.com/anthropics/skills/tree/main/skills/frontend-design --json
```

| Result | What Diffed does |
| --- | --- |
| Pass | Continues automatically. |
| Info | Shows the findings and continues. |
| Review | Stops unless a developer inspects the exact version and types `yes` in a terminal during this invocation. A blank answer stops. Hidden findings prevent approval. |
| Block | Stops. Change the source and scan again. There is no override. |
| Incomplete | Stops. Resolve the input, download or scanner error and retry. |

A Review is specific to the displayed snapshot and scanner revision. It expires with the command. A terminal cannot prove who answered. JSON and noninteractive runs never ask for approval. On `review_required`, agents should show the warnings and direct the developer to run the pinned comparison interactively. Never automate the reply.

To require the same instructions later, optionally supply `--reviewed-sha256` with the lowercase **SKILL.md** digest from inspection. Any mismatch stops the run. A matching digest cannot authorize a Review or Block. The separate snapshot SHA-256 also covers file names and executable flags.

For a local rehearsal, run `npx diffed-evals --offline --skill ./zine-style --prompt "Build a poster shop"`. Offline mode rejects remote sources and applies the same scan policy. GitHub needs network access to resolve a commit, check the tree and download the file once. Retries use the saved copy and rescan with the current engine, even if the original branch or folder changes.

Use a regular UTF-8 file up to 256 KiB with LF line endings, a lowercase hyphenated name, a description and a nonempty static body. Descriptions can use a single line or an indented YAML block (`>`, `|`, with optional `-` or `+`).

Optional fields include `license`, `version`, `compatibility`, `argument-hint` and a flat `metadata` mapping with two spaces of indentation. Diffed preserves the original bytes. Hooks, tool permissions and dynamic substitutions remain unsupported. Large Skills can consume more of the model’s context.

```md
---
name: zine-style
description: >-
  Design an editorial homepage
  for a small publication.
metadata:
  author: Studio Ink
  version: "1.0"
---
Use expressive typography and one accent color.
```

GitHub URLs must use HTTPS and simple path components. For branches containing slashes, use a commit SHA. Private repos, truncated Git trees and trees larger than 4 MB are unsupported. GitHub may rate-limit anonymous requests.

### Reading the report

With `--json`, look for `security` before `started`. It identifies the engine, revision, scope, snapshot digest, verdict, decision, up to 32 findings and the omitted count. A denied attempt ends with `error` and a structured `reason` such as `review_required`, `blocked`, `incomplete` or `pin_mismatch`. No run or prompt file is created on denial. The exit code is 0 for success, 1 for failure or denial and 130 for interruption.

Use `npx diffed-evals verify RUN_ID` or `npx diffed-evals view RUN_ID` to reopen recorded evidence offline. Earlier comparisons appear as unscanned. Local hashes check consistency and cannot establish authorship. When one page failed, `npx diffed-evals retry RUN_ID` keeps the original page and its historical evidence while applying a new decision to the retry. Add `--offline` for a fixture retry.

Frontend Design is included under Apache 2.0. Bouncer and SkillGuard use the MIT license. See NOTICE, Frontend-Design-LICENSE.txt and THIRD-PARTY-NOTICES.txt.
