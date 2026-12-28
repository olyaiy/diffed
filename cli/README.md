# Diffed

Compare one website prompt in two fresh sessions of the same installed Claude Code. The control receives the prompt alone. The treatment also discovers the pinned Frontend Design Skill and receives one instruction to invoke it. Diffed verifies the invocation and presents both outputs without ranking them.

## Run locally

Use the prebuilt binary in this checkout or build it with Rust 1.89 or newer. Run these commands from the repository root.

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

Substitute the printed 32-character ID. `verify` checks the saved prompt, settings, Skill pin, preflight evidence, distinct sessions, recorded model, invocation sequence and both output hashes. It needs no sign-in, installed Claude Code or network. The `verified` event includes the mode and hashes. Verification checks local consistency. It cannot establish authorship if someone replaces the manifest and all its evidence together.

Reopening a running viewer returns the same URLs. A stopped viewer gets a fresh port and token. If a failed pair saved one verified page, `view` labels it incomplete and only exposes that page. `verify` requires a complete pair. Use the viewer for untrusted generated HTML. Opening a raw file directly skips all viewer protections.

### Recover one failed page

When one page succeeds, Diffed prints its viewer link and a retry command before exiting with an error. No viewer starts on interruption or with `--no-viewer`. Run the suggested command once to spend only one additional generation.

```sh
diffed retry <run-id>             # original run used native Claude Code
diffed retry <run-id> --offline   # original run used scripted replies
```

Retry validates the stored prompt, settings, Skill revision, successful session evidence and HTML hash. It creates a new ID with `retry_of` and `reused_arm` in the manifest. The original record is unchanged. Both a complete pair and a pair with no verified pages are ineligible. If a retry stops during preflight, use the original ID again.

Rejected events have a sanitized label and a reason in the failed attempt. Exact repeats of validated user receipts with a matching UUID are ignored. A second tool call, changed receipt or unverified Skill expansion still fails. Raw agent messages are never saved.

### Requirements

- Apple Silicon macOS with `/usr/bin/sandbox-exec`, the native signed Claude Code **2.1.358** binary at `~/.local/bin/claude`, and an existing native Claude Max sign-in for `CLAUDE_CONFIG_DIR=~/diffed-runs/config`. Diffed has no login flow. Keep usage credits disabled. It never changes account settings.
- The existing reviewed files `SKILL.md` and `LICENSE.txt` under `~/diffed-runs/shootout/skills/frontend-design/`. These are pinned to [anthropics/skills at 41bbe19](https://github.com/anthropics/skills/tree/41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f/skills/frontend-design). The snapshot passed the repository scanner. Each run checks the two SHA-256 digests in [skill.rs](src/skill.rs), refuses links or additional files, and verifies the staged copy. The binary never downloads a Skill.
- A plain prompt of at most 8192 UTF-8 bytes with no slash commands, shell shortcuts or file mentions. Use a fresh website prompt without secrets. The prompt is in the local command arguments, is saved privately and reaches Claude on live runs.

### Agent interface and offline checks

```sh
diffed check --offline --json
diffed --offline --json --skill frontend-design --prompt "Build a signup page for a neighborhood book club"
diffed view <run-id> --json
diffed stop <run-id> --json
```

`--offline` runs the actual signed CLI against a loopback-only simulated model, with a throwaway fixture key and no Keychain access. It exercises native discovery, a real Skill tool invocation, response checks and the viewer. Both scripted replies use the same book club page regardless of the prompt. The manifest and viewer label them as fixtures. Remove `--offline` for a live run.

`--json` writes one JSON object per line with `elapsed_ms`, no terminal escapes and no automatic browser launch. The first `started` event includes `mode`, `id` and `manifest`. Per-session `progress` events include `arm` (`control` or `treatment`) and `stage`. A successful `complete` event includes `paths.manifest`, `paths.control`, `paths.treatment` and, with a viewer, `urls.control`, `urls.treatment`, `urls.comparison` and a `stop` argument array. If one page succeeds, `partial` includes only available paths and URLs plus a `retry` argument array. A retry emits `reused` for the preserved page. A failure ends with `error` and a sanitized message, plus the run ID and record path once created. Normal exit is 0, failure is 1, interruption is 130.

## What a verified pair means

1. Both fresh processes pass signature, version, sandbox, settings, hook, memory, MCP, command and Skill checks **before either prompt is sent**. The installed CLI still lists the built-in `plugin-authoring` in both sessions. Its invocation is denied. The only additional Skill in the treatment comes from its own `.claude/skills/frontend-design` directory.
2. Both receive the exact same user prompt, system instructions, `claude-opus-4-6`, medium effort, Skill-only tools, three turns, a 12,288-token output ceiling per response and 240 seconds per session. The treatment alone also receives the instruction in [claude.rs](src/claude.rs) to call `Skill(frontend-design)` exactly once before designing. The Skill body comes from the native tool. This measures explicitly requested use, including that instruction.
3. Diffed checks distinct session IDs, prompt replay, model on assistant messages and final usage, no denied permissions or web searches, and a successful end of turn. Treatment needs a matching tool request ID, successful tool result and exact expansion of the pinned body. Any Skill call fails the control. Progress messages alone prove none of those facts.
4. A verified result must separately deliver a bounded complete HTML document to be saved. Protocol status, website status, and design quality are separate. No aesthetic judgments or scores are assigned.

Each run has a private `~/diffed-runs/pairs/<run-id>/` directory. It holds `prompt.txt`, `manifest.json` and any verified `control/index.html` and `treatment/index.html`. The manifest records prompt and output hashes, Skill provenance, configuration, intervention, checks, timings, model, sanitized events, errors and reported token counts. `estimated_list_usd` is Claude Code's list-price estimate. Use the provider's billing records for actual charges. Raw streams, model reasoning, account identifiers and credentials stay out of the record. Normal completion, timeout and handled interruption remove temporary workspaces. Forced termination or power loss may leave temporary files.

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
- The viewer binds to `127.0.0.1`, checks the exact Host and random URL token, hashes saved pages before loading and serves only preassembled views. It puts escaped HTML inside separate sandboxed `srcdoc` frames. The restrictive content security policy blocks scripts, external assets, connections, nested pages and form submissions. Inline styles, embedded images and native HTML controls work. Treat viewer links as private. Do not enter personal information.
- This adapter pins the CLI's stream format, including experimental control messages for usage. Changes to the CLI, account reporting or macOS sandbox can block a run. Revalidate those changes offline before changing a pin or allowlist.

## Private packaging and tests

```sh
./cli/package.sh
(cd cli/target && shasum -a 256 -c dist/SHA256SUMS)
npx --offline --no-update-notifier --ignore-scripts --yes --package="$PWD/cli/target/dist/diffed-cli-0.1.0-darwin-arm64.tgz" diffed check --offline --json
```

The private npm tarball contains only package metadata and the exact release binary. It has no dependencies or install scripts. The first `--offline` restricts npm, the second restricts Diffed. The unscoped npm name `diffed` belongs to another package. Use the explicit local tarball. This local build has no public release, Developer ID signature or notarization.

```sh
cd cli
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo build --release --locked
node --test tests/offline.mjs
```

The last step uses the checkout's installed Playwright and Chromium for tests only. It requires the native binary and pinned snapshot, uses disposable homes and scripted model replies, and never downloads a browser. It covers isolation from unrelated project settings, native Skill use, the viewer, blocked requests, tampering, failed pairs, cancellation and shutdown.
