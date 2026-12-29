# Diffed

Compare one website prompt in two fresh sessions of the same installed Claude Code. The control receives the prompt alone. The treatment also discovers the selected Skill and receives one instruction to invoke it. Diffed verifies the invocation and presents both outputs without ranking them.

## Run with npx

On an Apple Silicon Mac with npm and native Claude Code 2.1.358, use your usual Claude Max login with usage credits disabled. Frontend Design comes bundled. No separate Diffed login, checkout, Rust toolchain or browser installation is needed to use the package.

Run [diffed-evals](https://www.npmjs.com/package/diffed-evals) from any directory. The published **0.1.0** package supports the bundled Skill. Custom sources and embedded Bouncer checks are in the local **0.2.0** build below.

```sh
npx diffed-evals check --offline
npx diffed-evals check
npx diffed-evals --skill frontend-design --prompt "Build a coffee shop homepage"
```

The first command uses scripted replies after npm downloads the package. The second checks your login without sending a prompt. The last uses included Claude usage. Avoid `npx diffed` because that name belongs to another project.

## Build from source

Build the local candidate with Rust 1.91 or newer and the macOS command line tools. Cargo fetches the locked [Bouncer revision](https://github.com/olyaiy/bouncer/tree/f6103de9dc6fd8370a150e84bf7d77c85e9f6dee) directly. Run these commands from the repository root.

```sh
# Skip the build if the binary is already present.
cargo build --release --locked --manifest-path cli/Cargo.toml
export PATH="$PWD/cli/target/release:$PATH"

# Verify both environments and the native plan without sending a generation prompt.
diffed check

# Generate a new pair using included Max usage.
diffed --skill frontend-design --prompt "Build a signup page for a neighborhood book club"
```

A terminal prints three local URLs and opens the comparison. Use `--no-open` for just the links, `--json` for agents, or `--no-viewer` to write files and exit. A browser and Node are optional for generation. Ctrl-C stops the active run. A viewer keeps running after the command exits and stops after an hour of inactivity.

```sh
diffed verify <run-id> --json
diffed view <run-id> --no-open
diffed stop <run-id>
```

Substitute the printed 32-character ID. `verify` checks the saved prompt, settings, Skill pin, preflight evidence, distinct sessions, recorded model, invocation sequence and both output hashes. It needs no sign-in, installed Claude Code or network. The `verified` event includes the mode, hashes and recorded scan decision. Both `view` and `verify` use local evidence without rescanning. Schema 1 and 2 runs are labeled `unscanned`. Verification checks local consistency. It cannot establish authorship if someone replaces the manifest and all its evidence together.

Reopening a running viewer returns the same URLs. A stopped viewer gets a fresh port and token. If a failed pair saved one verified page, `view` labels it incomplete and only exposes that page. `verify` requires a complete pair. Use the viewer for untrusted generated HTML. Opening a raw file directly skips all viewer protections.

## Generation settings (local 0.2.0 build)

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

## Test a custom Skill (local 0.2.0 build)

The published 0.1.0 package supports the bundled Skill only. Build from source for these commands.

Use a local directory, a public GitHub folder, a link to `SKILL.md` on GitHub, or a public repository URL if the file is at its root. Use `./frontend-design` to select a local folder instead of the bundled name. A passing Skill takes one command.

```sh
diffed --skill ./zine-style --prompt "Build a poster shop"
diffed --skill https://github.com/anthropics/skills/tree/main/skills/frontend-design --prompt "Build a poster shop"
```

Diffed scans an immutable copy with the built-in Bouncer library before either session starts. The bundled Skill includes `SKILL.md` and its license. **Custom Skills contribute only SKILL.md.** Scripts, assets and other siblings are ignored and unscanned. The scan runs locally without a Bouncer install, account, watcher or network call. Only use instructions you are comfortable sharing with Claude. A pass cannot establish that a Skill or its repository is safe.

`inspect` is optional and needs no Claude Code installation or login. It prints the local path or pinned GitHub commit and file link, findings and two separate digests. It never grants approval.

```sh
diffed inspect --skill ./zine-style --offline
diffed inspect --skill https://github.com/anthropics/skills/tree/main/skills/frontend-design --json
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

For a local rehearsal, run `diffed --offline --skill ./zine-style --prompt "Build a poster shop"`. Offline mode rejects remote sources and applies the same scan policy. GitHub needs network access to resolve a commit, check the tree and download the file once. Retries use the saved copy and rescan with the current engine, even if the original branch or folder changes.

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

### Recover one failed page

When one page succeeds, Diffed prints its viewer link and a retry command before exiting with an error. No viewer starts on interruption or with `--no-viewer`. Run the suggested command once to spend only one additional generation.

```sh
diffed retry <run-id>             # original run used native Claude Code
diffed retry <run-id> --offline   # original run used scripted replies
```

Retry validates the stored prompt, settings, Skill revision, successful session evidence and HTML hash. It creates a new ID with `retry_of` and `reused_arm` in the manifest. The original record is unchanged. The new record preserves the original page’s `reused_security` separately from the new `security` decision. Reused legacy pages stay unscanned. Even a retry of the control alone requires a fresh scan of the saved comparison input. Both a complete pair and a pair with no verified pages are ineligible. If a retry stops during preflight, use the original ID again.

Rejected events have a sanitized label and a reason in the failed attempt. Exact repeats of validated user receipts with a matching UUID are ignored. A second tool call, changed receipt or unverified Skill expansion still fails. Raw agent messages are never saved.

### Requirements

- Apple Silicon macOS with `/usr/bin/sandbox-exec`. Diffed checks the first `claude` file on an absolute PATH entry, falling back to `~/.local/bin/claude`. It requires an Anthropic-signed native **2.1.358** binary.
- Live runs use the default Claude Code profile via the CLI's own Keychain access. If signed out, run `claude auth login` in your normal terminal with the default profile. Custom `CLAUDE_CONFIG_DIR` overrides and API credentials are ignored. Only Claude Max with usage credits disabled is currently supported.
- The binary embeds unmodified [Frontend Design at 41bbe19](https://github.com/anthropics/skills/tree/41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f/skills/frontend-design) under [Apache 2.0](vendor/frontend-design/LICENSE.txt). Diffed verifies both hashes before use and checks the staged files again. It never reads an installed copy of the Skill.
- A plain prompt of at most 8192 UTF-8 bytes with no slash commands, shell shortcuts or file mentions. Use a fresh website prompt without secrets. The prompt is in the local command arguments, is saved privately and reaches Claude on live runs.

### Agent interface and offline checks

```sh
diffed check --offline --json
diffed --offline --json --skill frontend-design --prompt "Build a signup page for a neighborhood book club"
diffed view <run-id> --json
diffed stop <run-id> --json
```

`--offline` runs the actual signed CLI against a loopback-only simulated model, with a throwaway fixture key and no Keychain access. It exercises native discovery, a real Skill tool invocation, response checks and the viewer. Both scripted replies use the same book club page regardless of the prompt. The manifest and viewer label them as fixtures. Remove `--offline` for a live run.

`--json` writes one JSON object per line with `elapsed_ms`, no terminal escapes and no automatic browser launch. The `security` event precedes session setup and the run directory. It includes `engine`, `scanner_revision`, `policy_version`, `snapshot_sha256`, `scope`, `file_count`, `verdict`, `decision`, `findings` and `omitted`. Each finding has a fixed title, severity, rule ID, relative path and line when available. At most 32 findings are shown. GitHub events include the exact `commit`, `file_url` and `github_fetch_ms` for new downloads. The optional file pin is `skill.sha256["SKILL.md"]`. A successful inspection also emits `inspected`.

Allowed decisions are `allow` and `approved_review`. A denial emits `deny` followed by `error` with the same `reason`. Branch on `review_required`, `blocked`, `incomplete` or `pin_mismatch`. Inspect returns the report even when it exits 1. A denied scan creates no run or prompt file.

The subsequent `started` event for a comparison includes `mode`, `id` and `manifest`. Per-session `progress` events include `arm` (`control` or `treatment`) and `stage`. A successful `complete` event includes `paths.manifest`, `paths.control`, `paths.treatment` and, with a viewer, `urls.control`, `urls.treatment`, `urls.comparison` and a `stop` argument array. If one page succeeds, `partial` includes only available paths and URLs plus a `retry` argument array. A retry emits `reused` for the preserved page. A failure ends with `error` and a sanitized message, plus the run ID and record path once created. Normal exit is 0, failure is 1, interruption is 130.

## What a verified pair means

1. Local signature verification overlaps resolution and scanning. Both must succeed before authentication. The included-usage probe starts alongside the workers after login. Diffed rechecks the plan in each active session after the probe. Both workers must pass version, sandbox, settings, hook, memory, MCP, command and Skill checks **before either prompt is sent**. Diffed checks that the control workspace is empty and the treatment files still match the scanned bytes and permissions. The installed CLI still lists the built-in `plugin-authoring` in both sessions. Its invocation is denied. The only additional Skill in the treatment comes from its own `.claude/skills/<name>` directory.
2. Both receive the exact same user prompt, system instructions, `claude-opus-4-6`, medium effort, Skill-only tools, 50 turns, a 64,000-token output ceiling per response and no generation timeout by default. The treatment alone also receives the instruction in [claude.rs](src/claude.rs) to call `Skill(<name>)` exactly once before designing. The Skill body comes from the native tool. This measures explicitly requested use, including that instruction.
3. Diffed checks distinct session IDs, prompt replay, model on assistant messages and final usage, no denied permissions or web searches, and a successful end of turn. Treatment needs a matching tool request ID, successful tool result and exact expansion of the pinned body. Any Skill call fails the control. Progress messages alone prove none of those facts.
4. A verified result must separately deliver a bounded complete HTML document to be saved. Protocol status, website status, and design quality are separate. No aesthetic judgments or scores are assigned.

Each run has a private `~/diffed-runs/pairs/<run-id>/` directory. It holds `prompt.txt`, `manifest.json` and any verified `control/index.html` and `treatment/index.html`. For custom Skills, `skill.md` holds the exact saved instructions. Schema 3 links each new attempt to the recorded scan with `security_sha256`. The manifest records prompt and output hashes, Skill provenance, configuration, intervention, checks, timings, model, sanitized events, errors and reported token counts. `estimated_list_usd` is Claude Code's list-price estimate. Use the provider's billing records for actual charges. Raw streams, model reasoning, account identifiers and credentials stay out of the record. Normal completion, timeout and handled interruption remove temporary workspaces. Forced termination or power loss may leave temporary files.

### Live verification on December 27, 2026

The book club prompt above completed in **83 seconds** including preflight. Both fresh native sessions replayed the identical prompt and reported `claude-opus-4-6`. The first attempted pair had stopped on an unrecognized treatment event. Its event subtype was unavailable. A reproducible progress-event failure was fixed offline before starting the completed pair from scratch.

| Recorded fact | Without Skill | With Frontend Design |
| --- | --- | --- |
| Session time | 55.1 s | 72.7 s |
| Native Skill evidence | No project Skill or invocation | Request, successful result, exact body expansion |
| HTML bytes | 10,477 | 9,438 |
| SHA-256 prefix | `c873beed536b` | `bfbf3f39e165` |

The completed pair passed a separate on-disk verification. Chromium opened both individual routes and the comparison at desktop and phone sizes. No external requests were observed. This demonstrates one working pair. Website quality was left for the viewer to judge.

## Boundaries

- This is a local experiment for the signed-in user's own installed CLI. [Anthropic's credential guidance](https://code.claude.com/docs/en/legal-and-compliance) distinguishes individual use of the unmodified CLI from offering sign-in or routing other users' requests. Review its product terms before distributing anything. Diffed collects no credentials and never runs a remote job.
- The native CLI owns [authentication](https://code.claude.com/docs/en/authentication), including its macOS Keychain helper. Diffed clears the inherited environment, checks the first-party plan, checks fresh usage windows and requires the server's usage-credit flag to be false. It rechecks both session plans immediately before sending. Unknown status stops generation. There is no API-key fallback. [Enabled usage credits can incur additional charges](https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans). The checks cannot reserve capacity or prevent someone changing account settings concurrently.
- Each process runs under a deny-by-default macOS profile with a read-only disposable project and private writable temporary space. The native profile allows the signed CLI, Apple authentication helper and required system services. The trusted CLI can access its own login. User settings and project history are unavailable. No shell, file tools, code execution tools, MCP servers, hooks, browser, web search or web fetch are offered. Filesystem, execution and network denials are probed before generation.
- The only allowed network path from each native session is a dedicated loopback port for an HTTP CONNECT tunnel to exactly `api.anthropic.com:443` via [Claude Code's HTTPS proxy support](https://code.claude.com/docs/en/network-config). TLS runs end-to-end between Claude Code and Anthropic. Diffed does not terminate TLS, change trust roots, inspect authorization headers or log traffic. The service host is allowed as a whole. This is unsuitable for arbitrary executables or unreviewed Skills.
- The viewer binds to `127.0.0.1`, checks the exact Host and random URL token, hashes saved pages before loading and serves only preassembled views. It puts escaped HTML inside separate sandboxed `srcdoc` frames. The content security policy permits inline scripts for interactive runs and blocks remote scripts, fetch, external assets, nested pages and form submissions. Inline styles, embedded images and native HTML controls work. Treat viewer links as private. Do not enter personal information.
- This adapter pins the CLI's stream format, including experimental control messages for usage. Changes to the CLI, account reporting or macOS sandbox can block a run. Revalidate those changes offline before changing a pin or allowlist.

## Local packaging and tests

```sh
./cli/package.sh
(cd cli/target && shasum -a 256 -c dist/SHA256SUMS)
npx --offline --no-update-notifier --ignore-scripts --yes --package="$PWD/cli/target/dist/diffed-evals-0.2.0-darwin-arm64.tgz" diffed-evals check --offline --json
```

The npm tarball contains metadata, the exact release binary, the Skill license, attribution and Rust dependency notices assembled from the build artifacts. It has no npm dependencies or install scripts. The first `--offline` restricts npm, the second restricts Diffed. The unscoped npm name `diffed` belongs to another package. Use the explicit local tarball. This build has no Developer ID signature or notarization.

```sh
cd cli
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
./package.sh
bash tests/package.sh
node --test tests/offline.mjs
```

The last step uses Python 3 for the terminal fixture and the checkout’s installed Playwright and Chromium for tests only. It requires the native Claude Code binary, uses disposable homes and scripted model replies, and never downloads a browser. It covers isolation from unrelated project settings, native Skill use, the viewer, blocked requests, tampering, failed pairs, cancellation and shutdown.

See the [Phase 2 verification report](../docs/PHASE-2.md) for the policy matrix, benchmark commands and package measurements.
