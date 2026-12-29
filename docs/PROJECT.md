# Diffed · launch plan

[Open the CLI roadmap](roadmap.html)

**28 December 2026 · Target public release December 31 · Apply January 2, 2027**

**Product decision** — A developer asks their coding agent to compare a design Skill on a new website. The **Diffed Harness Orchestrator** runs the same harness twice with fresh context, the same prompt, model, tools and limits. Only one session uses the Skill. Show progress, then open both websites side by side. A single manual CLI command invokes that same workflow. The homepage explains the tool and showcases a real example.

## Five phases · 28 December

| Phase | Working now | Next proof |
| --- | --- | --- |
| 1. Harness Orchestrator | Local 0.2.0 runs paired Claude Code sessions, verifies Skill use, supports retries, settings and interactive previews. The Phase 1 baseline passed 20 Rust and 13 integration tests. | Clean reinstall passed on the development Mac. Track second-Mac compatibility separately. |
| 2. Security | Local 0.2.0 embeds [Bouncer](PHASE-2.md). One scan covers the exact treatment files before account or session setup. Review needs explicit terminal approval. Block and incomplete checks stop. | The local archive passed offline rehearsal and native zero-prompt checks on one Mac. 13 of 16 sampled files passed inspection. Defer the three requiring scripts, hooks or tool permissions. |
| 3. Evaluation | Records capture time, turns, tokens and estimated cost. Visual review works. | Repeat one prompt with and without a Skill. Report functional checks, blinded preferences, failures and resource use. |
| 4. Discovery | Homepage, catalog, Skill pages, comparison views and admin tools exist. | Publish one comparison tied to immutable run IDs and the tested Skill revision. |
| 5. Distribution and adoption | Public npm 0.1.0, agent JSON output and docs. | Release the verified 0.2.0 package and observe a developer completing their first comparison independently. |

**Next work** — Phase 3 evaluation. Freeze one prompt, settings and checks before collecting repeated pairs. The [Phase 2 results](PHASE-2.md) cover startup, security policy and packaging. npm remains at 0.1.0.

## Evidence

**28 December · Embedded scans** — The [local build](../cli/README.md#build-from-source) scans the bundled Markdown and license, or just the supported custom `SKILL.md`. Pass and Info continue in one command. The optional file pin cannot grant approval. Retry rescans saved bytes, keeps the reused page’s original evidence and never fetches a moving branch. Older records remain readable as unscanned. The existing sandbox and separate catalog scanner are unchanged. Verification used scripted generations and zero-prompt checks only.

**Earlier live comparisons** — The [Rust CLI](../cli/README.md) verified a fresh Opus 4.6 book club pair and recovered a partial coffee comparison. The coffee retry (`87505b625112245a04f6acae1e371720`) reused the original page byte for byte and generated only the Frontend Design page in a 113-second run. Only that session recorded Skill.request → Skill.success → Skill.expanded. Both pairs support visual review. Neither establishes a design-quality effect.

**28 December · Installation and login** — The [diffed-evals@0.1.0](https://www.npmjs.com/package/diffed-evals) npm package bundles the pinned Skill and finds signed Claude Code on PATH. Verified an offline pair with an empty home and npm cache. The packaged native check verified the default Max login and included usage without sending a prompt. 19 Rust and 9 offline integration tests passed. A live npx comparison using the default profile completed in 37 seconds (Kiln, `345d824eec62867d3af82af675527225`).

**28 December · Skill sources** — Local 0.2.0 accepts folders and public GitHub URLs. A live comparison loaded Frontend Design from a pinned GitHub revision in 35 seconds (Paper Tide, `d4064778d9a5602e3727eaeb6c1d6754`). Offline tests exercised a different local Skill, including recovery after the source was removed. Only standalone SKILL.md instructions are staged. This earlier build required a reviewed digest for custom inputs. The Phase 2 build makes the pin optional.

**28 December · Interactive previews** — Local 0.2.0 enables inline JavaScript in separate sandboxed frames. Compared two live Opus print shops and verified that incrementing and decrementing quantities updates each total. Settings now include the model, effort, generation timeout, turns, response token limit and script mode. New sessions default to 50 turns with no overall generation timeout. Pass `--timeout` in seconds to set one. Sonnet tested with scripted replies only. Existing static runs retain their original policy.

**Earlier clean reinstall** — Public 0.1.0 and packaged 0.2.0 passed offline checks outside the checkout. After reinstalling 0.2.0, live run `47ff711acc4eb048165eb971b593306c` completed in 30.7 seconds. Both pages recalculated totals and the viewer reopened. Offline recovery reused the successful page. This covers one Mac. The current adapter requires Claude Code 2.1.358 and a default Max login with usage credits disabled.

## Original Rust implementation plan · Dec 27

1. **Prove the main dependency first.** Launch the user's unmodified Claude Code CLI with its native sign-in in a disposable workspace. Confirm sign-in still works with fresh context and no inherited settings, memory, project history, hooks, MCP or unrelated Skills. Never copy credentials. Verify with benign fixtures that host files, child processes and network access are restricted. Permit required model traffic, block web search, fetch and arbitrary outbound requests. Stop if isolation cannot be established.
2. **Run a pair.** Start with one reviewed local Skill. Pin the exact files before either run, expose them to only one session and verify invocation. Later resolve GitHub URLs, installed Skills and catalog names into the same snapshot. Record settings, events and failures locally.
3. **Show results.** Stream progress for both sessions. Print clickable local links for each site and a combined view, with plain URLs for terminals without hyperlink support. Return structured events for agents. Keep output available after the parent command exits, isolate generated content and provide a stop command for any local viewer.
4. **Make invocation easy.** Keep Next.js in place. Start with one Rust crate, separate modules for the CLI, session orchestration, Claude adapter and viewer. Distribute prebuilt binaries directly and through a version-pinned npm launcher for npx. Package name undecided. The unscoped diffed npm package belongs to another project.

**Ship when** one agent request or manual command takes a new prompt to two inspectable websites without manual file handling. No existing projects, scoring, rankings or automatic agent detection. Re-estimate after the native sign-in and sandbox test. The earlier evaluation study is deferred.

## What existed before the SDK spike

Audit of `iteration-1` at `a4389f7` plus the existing uncommitted homepage and Method component. Local `main` still points at the starter. November’s mock gallery became a database-backed catalog with admin and ingestion. December added pinned files, commands, clean generation and full-page comparisons. December 24–25 added scanning, model matching, run provenance and removed mock listings and unused vote/lift fields. [Architecture and decisions](architecture.html) are more current than the migration-era status in [CLAUDE.md](../CLAUDE.md).

| Layer | What works and what it means |
|---|---|
| [Catalog](../src/db/catalog.ts) · [Skill page](../src/app/s/[skill]/page.tsx) | Next 16 App Router, React 19, Tailwind 4. Deck, index, publisher/source, copyable install command, paired posters, live treatment and synced command screenshots. Ordered by creation, with no quality ranking. New Method graphic is illustrative. Install command follows the repo without pinning the tested revision. |
| [Schema](../src/db/schema.ts) · [writes](../src/db/runs.ts) | Neon/Drizzle, migrations 0000–0007. Publishers own Skills, skill_files maps commits to blobs, skill_commands describes edits, examples hold prompts, runs point to artifacts and optionally a base. Atomic current-slot swap preserves history. Unique HTML hash prevents storing identical outputs twice. One current run per example/Skill/command/model cannot represent a repeated study in the UI. |
| [Import](../src/lib/skills/import.ts) · [admin](../src/app/admin/actions.ts) | GitHub snapshot, scanner, R2 file storage, publisher and external popularity stats. Duplicate IDs rejected. Password-gated admin has separate write path and manual provenance. Catalog reads cached by tag. Scripts revalidate. Reader, writer and owner intended to be separate. Popularity is external, not Diffed usage. |
| [Generation](../scripts/clean-run.sh) · [ingest](../scripts/ingest.ts) | Claude Code with separate config, safe mode and file/shell tools. Injects SKILL.md and directory instructions via system prompt. Records inputs before generation, parses model from log and checks file hashes at ingest. Direct HTML or Vite build, [Playwright capture](../ingest/template/screenshot.mjs), R2 artifacts on separate origin. This keeps generated JS off gallery pages. No first-party SDK orchestration, outcome table or automated study in this repo. |

### Evidence checked December 25

- Read-only Neon queries found **6 imported Skills, 4 example slots, 24 runs, 21 current**. Three current baselines, six direct treatments and twelve edits. Only fintech has a stored example prompt. Seed loads labels, so a fresh database cannot recreate the study.
- **Five current direct pairs** have equal recorded prompts within model and the current Skill commit. Impeccable uses Opus 5.5 with 478 characters. Four others share one Opus 5.6 baseline with 618 characters including extra completion instructions. These are two conditions on one task. The sixth pair, Frontend Design on AI landing, has two “manual” model labels, missing prompts and no treatment pin. Label as legacy or hide from evidence. All 12 edits reference a same-model plain row on the same example. Those are edits, not independent trials of generation.
- **Separate pilot** in the local `~/diffed-runs/shootout/` directory contains a static comparison, 16 Skills plus plain, logs, blinded assets, phone/desktop checks and per-run settings. Verified all five current 5.6 HTML hashes and prompts against those files. The report describes two blind Claude judges. From the stored scores, plain averaged 42.5/50, two Skills exceeded it, one tied and thirteen fell below. One shared baseline, one sample per condition, unknown judge reliability and variable machine load. Scores are hard-coded in the report generator. No independent reproduction of judging. Reuse the capture checks and study design lessons. Do not publish this as a win rate or a leaderboard.
- Local HTTP checks passed for home, index and all six detail pages, including a command URL. Two output routes redirected, unknown Skill returned 404 and signed-out admin redirected. All 63 current R2 HTML/poster/full objects returned HTTP 200 to HEAD. Reader lacked sampled insert/delete privileges. Clean temporary install and production build, lint, TypeScript and 25 scanner tests passed. No automated pairing or end-to-end suite found.
- **Public app unverified.** Config points to localhost. Private GitHub repo has no homepage or listed deployments. R2 files are reachable independently. No full browser interaction, fresh generation, admin mutation, upload, migration or production authentication test performed. Build success alone doesn't verify those flows.

### Where a comparison can mislead

1. Ingest warns on differing prompts and the catalog joins on example and model alone. A later baseline can silently change the comparison. Unknown models can match each other. Admin uploads can lack prompts. Publish studies by fixed attempt IDs and reject incomplete or unequal controls. Never resolve published evidence through the moving [output redirect](../src/app/o/[skill]/[example]/route.ts).
2. A command base is inferred at upload time. The catalog may substitute another plain run if the base disappears. Keep edits outside study results. Verify starting file hashes before future edit studies.
3. Injecting instructions tests guided generation. Explicit invocation tests using a Skill. Automatic discovery after installation is a third question. Label the actual intervention on every result. Don't claim automatic activation.
4. Scanning and clean configuration reduce risk. The repo runner grants Bash and lacks an enforced host boundary. The separate pilot attempts tighter settings. Verify isolation independently before reuse, including the renderer. Never run arbitrary submissions on a credentialed machine.

## Acceptance review

The [Anthropic posting](https://job-boards.greenhouse.io/anthropic/jobs/5446014008) lists January 3 as the deadline. Keep January 2. It emphasizes building with Claude, helping customers design evaluations, troubleshooting, reusable examples, technical discovery and explaining decisions. A developer making a better decision from the evidence is the strongest connection.

| Criterion | Demonstrated today | Release evidence to aim for |
|---|---|---|
| 1 · Role fit | Strong domain fit, limited customer evidence | One developer need traced to a product change and a recommendation |
| 2 · Claude SDK/API | CLI integration only in repo | SDK controls actual agent runs over API, collects usage and handles errors |
| 3 · Agentic engineering | Claude uses tools, operator coordinates runs | A bounded run, tool trace, verified invocation and explicit failure states |
| 4 · Evaluation | Some matched inputs, separate one-shot pilot | Repeats, frozen protocol, blind choices, checks and failures |
| 5 · User problem | Easy to inspect two designs, hard to decide | Show when the benefit is worth the time or cost |
| 6 · Full stack | Substantial working data and publishing paths | Stable study IDs, integration tests and public smoke check |
| 7 · Two-minute demo | Strong visual comparison, weak conclusion | Timed choice → reveal → evidence → action |
| 8 · Findings | Interesting pilot signal, low confidence | Counts per prompt, efficiency and one inspectable failure or counterexample if observed |
| 9 · Schedule | Feasible for a narrow study, high risk for a platform | Public by Dec 31 with Jan 1 reserved |
| 10 · Adoption | No verified public app or usage | External developer completes the decision unaided and reports what changed |
| 11 · Communication | Good operational README and diagram, incomplete reproducibility | Public method, sample manifest, runnable example, short case study and demo |

## Deferred study proposal



- **Question** — For these landing-page prompts, does explicitly using Frontend Design produce a page developers would choose to ship, at what extra cost? One fixed model, one pinned Skill, three new prompts (developer tool, productivity app, AI service), two independent pairs each. **12 generations, six pairs**. Pilot is excluded. Predeclare all prompt texts, checks, run order, limits and exclusions before collecting results. If the smoke pair influenced the protocol, exclude it.
- Alternate or randomize execution order within pairs. Fresh workspace and session each time. Hold user prompt, tool permissions, model settings, budget, network and renderer constant. Record treatment-specific instructions and Skill availability. Verify use in the trace and absence in controls. Record missed activation as a failure. If native invocation cannot be verified, switch the whole study to labeled instruction injection before collection or restart it.
- **Keep the data model small.** A versioned JSON manifest in the repo can drive a read-only study page referencing existing R2 artifacts. Store study/pair/attempt IDs, condition, exact prompt and digest, Skill SHA, SDK/runtime versions, requested and returned model, settings, timestamps, turns, tokens including cache, reported cost if available, status, checks and artifact hashes. Separate attempts from artifact identity. Keep private traces out of public files. Validate and replay a saved fixture without API access. No queue or schema rewrite required.
- **Quality** — Capture desktop and phone at fixed sizes. Record render errors, horizontal overflow, two prompt-specific requirements and one interaction per prompt. Inspect screenshots for clipping that DOM checks miss. Separate functionality from taste. Use two independent developers if available, randomized anonymous left/right, identical viewports, no metadata. Ask “Which would you ship for this prompt, and why?” Allow ties and neither. Save choices before reveal. Keep judge disagreement visible. Claude critique is optional and separately labeled.
- **Report** — Show all scheduled attempts and failures. No best-of selection. Keep retries linked and report originals. Report each reviewer’s choices over completed pairs, eligible denominators, per-prompt checks and paired elapsed time/token differences. Separate estimated API cost from actual billing. Six pairs are exploratory. Two people rating one pair do not create two generation trials. Never infer a universal improvement or collapse taste, reliability and cost into one score.
- **Safety and cost** — Use a reviewed snapshot, disposable isolated workspace, minimal tools, constrained egress, no inherited secrets, trusted API client outside generated code, separate restricted renderer and no public execution route. Verify denied access with benign fixtures. Start serially. Set hard turn/time/spend limits before the spike, then forecast the full batch from measured usage. Stop if limits cannot be enforced. Review generated HTML and third-party permissions before linking it. Screenshots alone suffice for the study.

## Review before collecting study data

- [Renderer](../scripts/pair/render.ts) checks the entire page for “200 OK”. A static terminal example could trigger a false failure. Check the specific status transition instead.
- [Pair validation](../scripts/pair/protocol.ts) currently rejects a pair when a design fails a UI check. Separate protocol validity from design outcomes so a broken treatment counts against the Skill. Retain every attempt.
- [Gateway](../scripts/pair/gateway.ts) matches the literal prompt in serialized JSON. Compare parsed prompt text before adding prompts with quotes or line breaks.

## Change log

Update this file and [the roadmap](roadmap.html) after each milestone or scope decision. Record date, commit or evidence link, actual hours, remaining risks and next action. Replace stale status at the top. Keep the protocol frozen once collection begins and log deviations.

- **Dec 25** — Initial audit. Chose one study over broad automation. No product changes. Next gate is one trustworthy SDK pair.

- **Dec 25 · SDK spike** — Independently reran the real SDK with simulated replies and offline Chromium. Verified six artifact hashes, treatment-only Skill request and success, both viewport checks, 30 tests, type check and lint. Fixture pages are identical by design. Live compatibility, quality and spend remain unknown.

- **Dec 26** — Set the paired runner default to Claude Opus 4.6 for both sessions. Live mode still uses API-key authentication.

- **Dec 26 · Product review** — [Local docs preview](https://diffed.localhost/docs) outlines the proposed CLI, agent integration and external capture. Review before implementing the interface. The current runner remains the only working paired workflow.

- **Dec 26 · Docs** — Split the preview into six linked pages with left navigation. Prototype setup is separate from proposed CLI behavior. Verified desktop and mobile navigation, lint and type checking.

- **Dec 27** — Narrowed v1 to agent-led generation and side-by-side viewing. Automated evaluation and external capture deferred.

- **Dec 27** — Fixed a tunnel timeout that could interrupt active responses after 90 seconds. Added partial previews, sanitized failure diagnostics and single-page retries. Verified live recovery, 18 Rust tests and 8 offline end-to-end tests.
- **Dec 27** — Verified first native Rust pair and local viewer. First-use setup is the next priority.

- **Dec 28 · Phase 2 · 0.7 hours to local verification** — [Embedded scanner, policy matrix and measurements](PHASE-2.md). Passed 35 Rust and 18 CLI tests plus an offline archive rehearsal. Both offline medians fell by about 52 ms. The package grew by 810,359 bytes. Both builds stopped once on an unverifiable usage report. A fresh install later verified the plan with zero prompts. The 256 KiB limit, descriptive metadata support and formatted price handling raised successful inspections from 3 to 13 of 16 sampled Skills. Dopedesign and Unslop both completed native offline comparisons. Check a second Mac before distribution. Next, choose the Phase 3 prompt, settings and checks before a repeated evaluation.
