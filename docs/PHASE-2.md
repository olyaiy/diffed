# Phase 2 · Skill security in Diffed

[Project plan](PROJECT.md) · [CLI guide](../cli/README.md#test-a-custom-skill-local-020-build) · 28 December 2026

**Implemented and verified locally in 0.2.0 on one Apple Silicon Mac.** The published 0.1.0 package still supports only bundled Frontend Design and predates this scan. No generation prompts went to a live model during Phase 2. No package was published.

## What runs

The [resolver](../cli/src/skill.rs) builds one immutable Bouncer snapshot. It supplies the same bytes to the [scan](../cli/src/security.rs), the treatment workspace, the saved custom file and the native Skill expansion check. The bundled snapshot contains `SKILL.md` and `LICENSE.txt`. A folder or GitHub URL contributes only the regular, static `SKILL.md` file, at most 256 KiB. Every staged file is non-executable. Siblings are outside the scan and never staged.

[Preflight](../cli/src/run.rs) overlaps resolution and scanning with local Claude Code lookup and signature verification. Both gates must succeed before a prompt file, authentication, usage probe or session can start. After login, the existing usage probe runs alongside worker startup. Its initialization wait and all billing checks remain. Each active worker must reconfirm its plan after the probe. The control workspace must be empty and the treatment files, paths and executable flags must still match before either prompt. The sandbox profiles, model prompts and catalog scanner are unchanged.

`inspect` reports the decision without looking up Claude Code, asking for approval or storing trust. `check`, comparisons and retries use the same policy. Normal exit is 0, denial or failure is 1, and interruption is 130. JSON emits a `security` event before setup and repeats a denial's typed `reason` in the final `error`. The Diffed policy version is 1. The pinned engine identifies itself as `bouncer/0.1.0+skillguard/0.1.6+policy/3`.

## Verified policy and compatibility

| Case | Observed result |
| --- | --- |
| Pass and Info | Bundled and local scripted pairs completed without a file pin. Info showed the fixed SG-013 title and location without echoing a private marker. Ignored sibling files had no effect. |
| Review | The B104 fixture required a fresh, explicit `yes` on a terminal with the source, scope, digests and revision visible. Blank, decline, pipe, JSON on a terminal, matching pin and previous approval never granted access. Interrupt exited 130. An approved fixture recorded `approved_review` and staged the displayed bytes after the original file changed. |
| Block and incomplete | B101 won over Review and a pin mismatch. Unreadable input, unsupported syntax, partial downloads and injected scanner failures stopped before setup. No run directory or prompt was created. An unavailable Claude binary never obscured a scan denial. |
| Scope and integrity | A pin mismatch stopped passing content. Changing staged bytes, the license, executable flags or workspace contents stopped preflight. The report is bounded to 32 findings with an omitted count. Omitted findings prevent Review approval. Two maximum reports fit the 64 KiB record budget. |
| Billing and cancellation | Fake workers proved overlap after login, plan rechecks after the probe and cleanup on denial, partial startup, interruption and failed recheck. Tests also reaped a stalled download and a verifier with closed stdout. |
| Retry and history | A simulated older Pass on saved bytes became Review or Block under current rules and could not run. A permitted retry regenerated only the missing page. A second retry kept the original page and revision. Changed evidence failed verification. Schema 1 and 2 fixtures reopened as `unscanned`, including records made with the older binaries. |
| Distribution | The tarball passed checksum, binary, README and license checks. Inspection worked before Claude was available. Block and Review both stopped, even with npm’s `--yes` and a matching Review pin. Adding only the signed Claude binary let bundled and local offline pairs complete and verify. The rehearsal used a fresh home and npm cache without Bouncer on PATH. |

[Schema 3](../cli/src/record.rs) saves the allowed decision in `security` and binds it to each new attempt via `security_sha256`. A retry keeps `reused_security` separately, or null for an unscanned legacy page. A retry scans the stored input once with today's engine. `verify` and `view` only check the historical evidence. Local hashes detect inconsistencies but cannot establish authorship if all artifacts are replaced.

**Compatibility update.** After raising the limit from 16 to 256 KiB and supporting descriptive metadata and multiline descriptions, 11 of the same 16 local files passed inspection. Recognizing formatted prices and sentence-ending inline punctuation raised that to 13 of 16. Both dopedesign and unslop completed offline pairs with native Claude Code and simulated model responses. Impeccable and taste-skill use scripts or hooks, and oil-ui declares tool permissions. Bare dollar-prefixed integers remain ambiguous with positional arguments and are rejected. An offline native session expanded a 256 KiB fixture and a separate retry restored a file above 16 KiB. The original timings and hashes below predate this change.

**Original compatibility sample.** Of 16 existing local design Skills, only `banger-ui`, `craft` and `frontend-design` met the standalone input rules. All three passed. Nine exceeded 16 KiB, two used unsupported dynamic syntax and two used unsupported frontmatter. Those 13 were incomplete before scanning. No false positive was observed among the three eligible files. This small sample cannot establish a detection rate or repository safety.

## Release measurements

One M4 Max running macOS 27.3.1, native Claude Code 2.1.358, Rust 1.100.0, Node 22.23.5 and npm 10.9.9. The baseline is the **pre-edit 0.2.0 working tree**, including the existing uncommitted CLI changes at `19d1ac2`. Both builds used the same [package script](../cli/package.sh) release settings, stripping, thin LTO and home path remapping. The [benchmark](../cli/tests/benchmark.py) alternated build and input order in fresh processes. Values are milliseconds, median / nearest-rank p95. For two or three trials p95 is just the maximum.

| Operation | Completed pairs | Before | Phase 2 | Change |
| --- | ---: | ---: | ---: | ---: |
| Offline check · bundled | 60 | 763.32 / 777.45 | 710.88 / 723.70 | −52.44 / −53.75 |
| Offline check · local | 60 | 762.67 / 784.54 | 710.74 / 736.47 | −51.93 / −48.07 |
| Native check · bundled | 2 | 10,572.36 / 10,666.07 | 7,639.62 / 7,688.22 | −2,932.74 / −2,977.85 |
| Empty-cache npm install | 30 | 216.64 / 247.59 | 259.64 / 279.59 | +43.00 / +32.00 |
| GitHub inspection · total | 3 | 719.73 / 1,060.21 | 726.57 / 729.13 | +6.84 / −331.08 |

**The offline target was met.** Both medians improved by about 52 ms and both p95 values fell. The two completed native pairs saved about 2.93 s at the median. This is a small sample.

**Native failures.** In the third pair the baseline succeeded in 10,572.30 ms and the candidate could not verify included Max usage. A separate follow-up stopped on the baseline with the same error. Both denials sent zero prompts. The table excludes that unmatched baseline and both failures. The cause remains unknown. Before the final cancellation fix, three paired checks completed at 10,395.19 / 10,499.19 ms on the baseline and 7,587.37 / 7,686.07 ms on the candidate.

**Packaged native check.** About five minutes later, a fresh npm install of the final tarball passed `check --skill ./zine-style --json` with no file pin. It reported one scan, two ready workers, `included_usage_verified: true` and `prompts_sent: 0` at 7,657 ms on the CLI's internal clock. This separate check is excluded from the paired timings. The usage validation code is unchanged.

- **Readiness** runs from process launch to receipt of `checked` after both workers were ready and all applicable plan and workspace checks passed. Every check asserted zero prompts. The local baseline received the exact file pin. Neither build performed a preliminary inspection. Native checks used the same login. Separate zero-prompt checks also passed for an unpinned local folder and a pinned GitHub Skill.
- **Scan cost** for 19,564 bundled bytes was 7.31 / 8.61 ms across 50 fresh release proof processes (a first batch measured 7.67 / 8.32 ms), including in-memory snapshot construction and the first scan, excluding disk reads and launch. The first 30-pair integration trial showed a local median regression of 5.48 ms. Replacing the fixed 20 ms child-exit poll with a 1–20 ms backoff improved both inputs on repeat. A subsequent 60-pair run before the cancellation fix saved 38.98 ms bundled and 31.10 ms local at the median. No safety check was removed.
- **GitHub** used [Frontend Design at 41bbe19](https://github.com/anthropics/skills/tree/41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f/skills/frontend-design). The candidate spent 706 / 708 ms in the resolver. Total median inspection took 6.84 ms longer. Network variation dominates this small sample. The baseline lacks a fetch timer. Both versions resolve in three GETs, one each for commit, tree and pinned raw file. A request-counting fixture checks the candidate sequence. Scanning, retry and historical verification add zero. Offline mode rejects a remote input.
- **First use** measures `npx --offline` from an already downloaded tarball through version output, with a separate empty cache, home and working directory each time. Registry transfer is excluded. The larger archive added 43.00 ms at the median and 32.00 ms at p95.

| Artifact | Baseline bytes | Phase 2 bytes | Increase |
| --- | ---: | ---: | ---: |
| Stripped binary | 1,014,400 | 2,929,584 | 1,915,184 (+188.8%) |
| npm tarball | 500,099 | 1,310,458 | 810,359 (+162.0%) |

The lockfile grew from 22 to 128 packages including Diffed and other targets. The arm64 build emitted 94 distinct dependency packages including build tools. The 1.31 MB tarball includes the [pinned Bouncer library](https://github.com/olyaiy/bouncer/tree/f6103de9dc6fd8370a150e84bf7d77c85e9f6dee), SkillGuard, Frontend Design's Apache 2.0 license and [dependency notices](../cli/notices.mjs). There are no npm dependencies or lifecycle scripts. No separate scanner, service or watcher is required. Only libSystem and libiconv appear in `otool -L`. No upstream dependency split was needed for this build. A second package build on the same machine produced byte-identical artifacts. The archive has no Developer ID signature or notarization.

| Artifact | SHA-256 |
| --- | --- |
| Baseline binary | `a13376a41f0a7be96c743998052bfea8b6bfb82ec12b47de2ef86fbe91353ea1` |
| Baseline archive | `533b834ad446eccb7020419752bb39051d40925ffd707f4918abf89fb15fbf1b` |
| Phase 2 binary | `f69e25ebd97aa1d0edfe2c729b93e1f48ad573c8bc794c782faccbc6359a9a42` |
| Phase 2 archive | `8271801b9f9a9638e77a672845e711367ff496014d8f6f1680a493f9e024ec88` |

## Reproduce the checks

Baseline passed 20 Rust and 13 CLI integration tests. Phase 2 passed 35 Rust tests on both Rust 1.91.0 and 1.100.0, 18 offline integration tests, the archive rehearsal, 82 project tests, formatting, Clippy, TypeScript and lint. The minimum Rust toolchain also built a release and passed an offline check. Cargo needs the locked sources cached for offline builds. Integration tests require the signed native CLI, Python 3 and the project's Playwright and Chromium installation.

```sh
# From the project root
npm test
node_modules/.bin/tsc --noEmit --incremental false
npm run lint

cd cli
export CARGO_NET_OFFLINE=true
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
./package.sh
bash tests/package.sh
node --test tests/offline.mjs

# With Rust 1.91.0 installed, isolate minimum-version builds from the package.
CARGO_TARGET_DIR=target/msrv cargo +1.91.0 test --locked
CARGO_TARGET_DIR=target/msrv cargo +1.91.0 build --release --locked
target/msrv/release/diffed check --offline --json
```

The local `target/phase-2/baseline` directory holds the frozen CLI source, binary and archive. Benchmark samples are under `target/phase-2/measurements`. These are ignored build artifacts. For another checkout, save the pre-change package in the same layout first. The last two commands need network access and the native check needs the default Max login. Neither sends a generation prompt. The benchmark stops on the first failed check and keeps completed samples.

```sh
base=target/phase-2/baseline
archive=dist/diffed-evals-0.2.0-darwin-arm64.tgz
python3 tests/benchmark.py "$base/release/diffed" target/release/diffed --pairs 60
python3 tests/benchmark.py "$base/$archive" "target/$archive" --mode install --pairs 30
python3 tests/benchmark.py "$base/release/diffed" target/release/diffed --mode github --pairs 3
python3 tests/benchmark.py "$base/release/diffed" target/release/diffed --mode live-check --pairs 3
```

## Original handoff

<details>
<summary>Design, acceptance criteria and estimates from 28 December, before implementation</summary>

## Decision

Build Bouncer's local Rust scanner into Diffed. Scan the exact files Claude could receive before launching **either** session. Make a clean comparison as simple as it is with the bundled Skill. Stop questionable runs before they consume generation allowance. Keep the existing sandbox even when a scan passes.

This phase covers the CLI. It does not certify a repository, authorize installing a Skill into a personal agent, or validate generated JavaScript. The catalog's existing scanner remains separate.

## User experience

A developer or agent supplies a folder, GitHub URL or bundled name. No Bouncer installation, account, background process or additional service is required. These examples describe the proposed CLI.

```sh
diffed --skill ./zine-style --prompt "Build a poster shop"
diffed inspect --skill https://github.com/anthropics/skills/tree/main/skills/frontend-design --json
```

Example terminal output for a passing folder

```text
zine-style · SKILL.md only
Bouncer · Passed · 1 file
Without Skill   Generating
With Skill      Generating
```

Example when a decision is needed

```text
Bouncer · Review required · SKILL.md line 9 · B104
The instructions ask for an action at install time.
No Claude sessions started. Review the pinned file before continuing.
```

Show the resolved commit and a link to the exact GitHub file, or the local file path, for human inspection. Never print untrusted excerpts as terminal instructions. Avoid absolute personal paths in saved reports. Make it explicit that custom Skills only contribute SKILL.md, even if the folder contains scripts.

## Policy

| Result | Default | Can a developer continue? |
| --- | --- | --- |
| Pass | Continue with one short status line | No action needed |
| Info | Continue and summarize findings | No action needed |
| Review | Stop both sessions | Yes, after inspecting the exact scanned version |
| Block | Stop both sessions | No override. Change the source and scan again |
| Incomplete | Stop both sessions | Resolve the read, validation or scanner error and retry |

The [Rust library](https://github.com/olyaiy/bouncer/blob/f6103de9dc6fd8370a150e84bf7d77c85e9f6dee/src/scan.rs) has four verdicts. Incomplete is a Diffed failure state, never a pass. Preserve specific input errors such as unsupported frontmatter. An unsupported source or failed download does not imply malware.

### Approval and agent behavior

- Keep `--reviewed-sha256` as an optional exact SKILL.md content check for compatibility. Always reject a mismatch. Remove the requirement to supply it on every passing custom Skill. It cannot authorize a Review or Block.
- For Review, offer interactive confirmation on a real terminal with the finding, source, fingerprint and scope visible. Require an explicit affirmative action. Default to stop. Bind it to this invocation, the snapshot digest and engine revision. Do not persist trust.
- JSON and noninteractive runs return `review_required` immediately. The initiating agent should surface the warning and direct the developer to run the pinned comparison interactively. No automatic approvals, approval-bearing retry commands or global bypass. A terminal confirmation adds friction to automation but does not prove human identity.
- If a scan produces more findings than can be shown, report the omitted count. Do not permit approval of a Review with hidden findings. A Block always wins.
- Preserve CLI exit conventions. Return 0 for allowed runs that complete, 1 for a denied or failed run, 130 for interruption. For `inspect`, return the report even on denial and use the same policy status. Agents branch on the structured reason.

## Performance requirements for the implementing agent

Aim for equal or faster startup on passing Skills. Measure from CLI launch until both sessions are ready to receive prompts. Report first-time npm installation separately. Model generation time varies independently.

Local planning measurements on Apple Silicon, 28 December 2026

| Operation | Median | Sample |
| --- | ---: | --- |
| Build the in-memory snapshot and scan bundled Frontend Design plus its license | 7.4 ms | First scan in each of 50 fresh release processes, p95 9.1 ms. Excludes reading files and process launch |
| Verify the installed Claude Code signature using Diffed's existing codesign arguments | 605 ms | 5 separate calls, range 585–616 ms |

These are independent timings. The integrated CLI still needs measurement.

1. In commands that already require Claude Code, start local binary lookup and signature verification concurrently with Skill resolution and scanning. This only runs the system signature verifier. Join both checks before authentication. Preserve denial reasons, cancellation and cleanup. Keep `inspect` independent of Claude Code.
2. Resolve once, scan once per pair and stage those same bytes. No extra GitHub requests, separate scanner process, preliminary `inspect` command or persistent verdict cache. Rescan on retry.
3. For a potential speedup, try running the existing included-usage probe alongside worker startup after authentication and approval. Both already precede prompt submission. Keep the probe's initialization wait, recheck each active session after the probe, and require all checks to succeed before either prompt. Test probe denial, interrupted startup and partial failure with fake workers. Keep this optimization only if it saves measurable time and all workers are cleaned up on failure.
4. Compare baseline and candidate release binaries in alternating order on the same Mac. Use at least 30 fresh processes per build for `check --offline` with bundled and passing local inputs, supplying the baseline's required hash. Record median and p95 per input. Target no increase in median and at most 20 ms added at p95. Investigate regressions and repeat noisy measurements. Separately use a few paired live `check` runs with zero generation prompts to verify any account-check speedup. Report GitHub fetch time separately and compare request counts. Include package size, results and test commands in the handoff. Never skip a safety check to meet a timing target.

## Implementation sequence

### 1. Prove the dependency and freeze the baseline · 1–2 hours

- Record the current 0.2.0 candidate and tests before adding the dependency. Keep the published 0.1.0 behavior documented separately.
- Pin package `bouncer-cli` as library `bouncer` at [f6103de](https://github.com/olyaiy/bouncer/tree/f6103de9dc6fd8370a150e84bf7d77c85e9f6dee), the public revision checked during planning. Commit the lockfile. No sibling checkout or Homebrew installation should be required.
- Diffed currently declares Rust 1.89 and Bouncer requires 1.91. Test the supported build toolchain and align the declared minimum and source build docs. End users still use the prebuilt npm binary.
- Compile a release build and measure archive size, cold scan time and the dependency change against the baseline. Check redistributed licenses and notices. Bouncer's package includes CLI and network dependencies. Only split out a smaller upstream library if a measured issue warrants it.
- First proof: scan bundled Frontend Design and an inert flagged fixture in memory, with no Claude process, network lookup, installed Bouncer or service.

### 2. Put one check in every execution path · 2–3 hours

- In [skill.rs](../cli/src/skill.rs), resolve once and retain the exact bytes. Build `bouncer::Snapshot::from_files` with the staged relative paths and executable flags. Bundled Frontend Design includes its license. Local and GitHub inputs include only the supported SKILL.md. Never scan a whole folder and imply ignored files were evaluated as part of the test.
- Add a small security module wrapping `bouncer::scan`. Keep Bouncer's full snapshot digest distinct from the existing per-file SHA-256. The snapshot digest covers file names and executable flags too. Check that the report matches the snapshot.
- Pass only an approved snapshot into [run.rs](../cli/src/run.rs) preflight. Resolve → validate → scan → decide → authenticate → start workers. No auth, usage probes, prompt storage or worker startup on denial. The control workspace remains empty. Recheck installed hashes in the treatment workspace before sending either prompt.
- Route `inspect`, `check`, generation and offline fixtures through the same policy. `inspect` needs no Claude login. Offline still rejects remote sources. The scanner itself makes no network requests. The GitHub resolver still needs network access to fetch the pinned file.
- Preserve the restrictions on shell execution, tools, settings, hooks, memory and network access. Never pass scan findings or warnings into either model's prompt.

### 3. Explain decisions and preserve evidence · 2–3 hours

- Add a `security` JSON event before session setup and a typed failure reason for denied runs. Include engine, pinned scanner revision, policy version, snapshot digest, scope, file count, verdict, decision, rule IDs, relative paths, line numbers, safe titles and omitted count. Keep diagnostics bounded. No raw file text, account identifiers or credentials.
- Extend [record.rs](../cli/src/record.rs) to record the successful preflight and approval decision, including approved Review. Check the existing 64 KiB manifest limit with worst-case findings. Store a bounded summary if needed. A denied attempt only needs the CLI report.
- [Retry](../cli/src/run.rs) must rescan the saved bytes with the current engine, without fetching the moving branch. Preserve the original evidence for the reused page and record the new decision separately. If the verdict worsens, enforce the new decision. Remove automatic review arguments from [viewer.rs](../cli/src/viewer.rs).
- `view` and `verify` remain offline historical operations. Old runs remain readable and are labeled unscanned when evidence is absent. Never describe an old result as passing today's rules. Local hashes check consistency and cannot prove authorship against a rewritten record.

### 4. Prove the policy and release candidate · 3–4 hours

| Test | Required observation |
| --- | --- |
| Bundled, local and pinned GitHub | Real scanner runs on the exact staged bytes. Only treatment sees the selected Skill |
| Pass and Info | No mandatory hash entry. Info appears in text and JSON |
| Review | JSON stops without waiting. Interactive decline stops. Explicit confirmation permits only this run |
| Block, unreadable input, unsupported syntax, scan failure | No workers, account calls or prompt submission. Supplied hashes do not override denial |
| Source changes after inspection or scan | Optional pin mismatch stops. Staging uses the immutable scanned copy or aborts |
| Retry after a rule change | Newly blocked saved content cannot run. Prior pages and records remain intact |
| Older manifests and altered evidence | Old comparisons reopen. Inconsistent scope, digest or decision fails verification |
| Packaging | Clean cache, no Bouncer executable on PATH, no watcher dependency. Test the actual archive and all existing CLI tests |

Use inert text fixtures and a fake worker-start counter for denial cases. Run at least one end-to-end case per verdict with the pinned scanner. Use injected errors for incomplete scans. Rehearse a clean comparison and a denied comparison with the same package. Update CLI help, npm README, website examples and the roadmap. Record any false positives on a small set of real design Skills. No detection-rate claims from this sample.

## Finish line

The developer runs one command with a compatible Skill. Clean inputs proceed without new setup. A flagged input explains what happened before either agent starts. The same decision is intelligible to a calling agent. The run record identifies what was scanned and which policy allowed it. The package passes the matrix above without weakening existing isolation.

Estimated effort is **8–12 focused engineering hours**. Allow extra time if dependency packaging or scanner compatibility requires upstream work. The critical path is dependency proof → checked snapshot → CLI decisions and records → package rehearsal. Bouncer's Homebrew release is independent.

## Defer

Multi-file Skills and executable helpers, remote reputation checks, a permanent trust store, replacing the catalog scanner, website security badges, scanning generated sites, background monitoring and scanner configuration. Revisit multi-file Skills when standalone instructions exclude a real priority Skill. Keep generated-page isolation as a separate concern.

</details>
