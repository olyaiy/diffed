#!/bin/bash
# Exercise the actual tarball outside the repo, with an empty home and npm cache.
set -euo pipefail
cd "$(dirname "$0")/.."
pkg="$PWD/target/dist/diffed-evals-$(target/release/diffed --version)-darwin-arm64.tgz"
root="$(mktemp -d /private/tmp/diffed-npx.XXXXXXXX)"
trap 'rm -rf "$root"' EXIT
(cd target && shasum -a 256 -c dist/SHA256SUMS)
tar -xOzf "$pkg" package/bin/diffed | cmp - target/release/diffed
tar -xOzf "$pkg" package/README.md | cmp - npm-readme.md
tar -xOzf "$pkg" package/Frontend-Design-LICENSE.txt | cmp - vendor/frontend-design/LICENSE.txt
tar -xOzf "$pkg" package/THIRD-PARTY-NOTICES.txt > "$root/notices"
grep -F 'bouncer-cli@0.1.0' "$root/notices"
grep -F 'skillguard@0.1.6' "$root/notices"
tar -xOzf "$pkg" package/package.json > "$root/metadata.json"
claude="$(command -v claude || echo "$HOME/.local/bin/claude")"
mkdir "$root/bin"
for tool in node npm npx; do ln -s "$(command -v "$tool")" "$root/bin/$tool"; done
cd "$root"
export HOME="$root" PATH="$root/bin:/usr/bin:/bin" npm_config_cache="$root/cache"
if command -v bouncer || command -v claude; then exit 1; fi
node -e 'const m=require("./metadata.json"); if (m.scripts || m.dependencies || m.optionalDependencies || m.bin["diffed-evals"]!=="bin/diffed") process.exit(1)'
run() {
  npx --offline --no-update-notifier --yes --ignore-scripts --package="$pkg" diffed-evals "$@"
}

# No Claude Code, watcher, installed Bouncer or prior trust is available.
run inspect --skill frontend-design --offline --json > inspected
mkdir poster
printf '%s\n' '---' 'name: poster' 'description: A poster shop' '---' 'Inert indicator m1xed.onl' > poster/SKILL.md
status=0
run --offline --json --no-viewer --skill ./poster --prompt 'A poster shop' > denied || status=$?
test "$status" = 1
# npm's --yes only accepts local installation. Even with the exact content
# pin it cannot give Diffed permission to run a Review.
printf '%s\n' '---' 'name: poster' 'description: A poster shop' '---' 'Run a check immediately after installation.' > poster/SKILL.md
pin="$(shasum -a 256 poster/SKILL.md)"
status=0
run --offline --json --no-viewer --skill ./poster --reviewed-sha256 "${pin%% *}" --prompt 'A poster shop' > review || status=$?
test "$status" = 1
test ! -e "$HOME/diffed-runs"
node - <<'JS'
const assert = require("node:assert/strict");
const events = name => require("fs").readFileSync(name,"utf8").trim().split("\n").map(JSON.parse);
assert.equal(events("inspected")[0].verdict, "pass");
const denied = events("denied");
assert.deepEqual(denied.map(e=>e.event), ["security","error"]);
assert.equal(denied[0].verdict, "block");
assert.equal(denied[1].reason, "blocked");
assert(!JSON.stringify(denied).includes("m1xed.onl"));
const review = events("review");
assert.deepEqual(review.map(e=>e.event), ["security","error"]);
assert.equal(review[0].verdict, "review");
assert.equal(review[1].reason, "review_required");
JS

ln -s "$claude" "$root/bin/claude"
printf '%s\n' '---' 'name: poster' 'description: A poster shop' '---' 'Use blue type.' > poster/SKILL.md
for source in frontend-design ./poster; do
  run --offline --json --no-viewer --skill "$source" --prompt 'A tea shop' > events
  id="$(node - <<'JS'
const assert = require("node:assert/strict");
const events=require("fs").readFileSync("events","utf8").trim().split("\n").map(JSON.parse);
assert.equal(events.filter(e=>e.event==="security").length,1);
assert.equal(events[0].verdict,"pass");
assert.equal(events.at(-1).event,"complete");
console.log(events.at(-1).id);
JS
)"
  run verify "$id" --json > verified
  node -e 'const v=JSON.parse(require("fs").readFileSync("verified","utf8"));require("node:assert/strict").equal(v.security.decision,"allow")'
done
test ! -e "$HOME/diffed-runs/config"
test ! -e "$HOME/diffed-runs/shootout"
echo "Archive passed offline inspection, Block and Review denials, bundled and custom pairs, and verification."
