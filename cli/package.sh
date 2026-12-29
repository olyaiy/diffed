#!/bin/bash
# Build a self-contained release archive without publishing it.
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$(uname -s)-$(uname -m)" != Darwin-arm64 ]]; then
  echo "This build requires Apple Silicon macOS." >&2
  exit 1
fi

export RUSTFLAGS="${RUSTFLAGS:-} --remap-path-prefix=$HOME=/build"
mkdir -p target/dist
stage="$(mktemp -d "$PWD/target/dist/.pack.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
cargo build --locked --release --target-dir target --message-format=json-render-diagnostics > "$stage/build.jsonl"
version="$(target/release/diffed --version)"
name="diffed-evals-${version}-darwin-arm64"
mkdir -p "$stage/package/bin"
node notices.mjs < "$stage/build.jsonl" > "$stage/package/THIRD-PARTY-NOTICES.txt"
install -m 755 target/release/diffed "$stage/package/bin/diffed"
install -m 644 vendor/frontend-design/LICENSE.txt "$stage/package/Frontend-Design-LICENSE.txt"
printf '%s\n' 'Includes unmodified Frontend Design by Anthropic, Apache-2.0.' 'https://github.com/anthropics/skills/tree/41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f/skills/frontend-design' \
  'Includes Bouncer (MIT) and SkillGuard (MIT). See THIRD-PARTY-NOTICES.txt.' \
  'https://github.com/olyaiy/bouncer/tree/f6103de9dc6fd8370a150e84bf7d77c85e9f6dee' > "$stage/package/NOTICE"
install -m 644 npm-readme.md "$stage/package/README.md"
cat > "$stage/package/package.json" <<EOF
{
  "name": "diffed-evals",
  "version": "$version",
  "description": "Compare two local Claude Code website generations with and without a design Skill",
  "license": "UNLICENSED",
  "publishConfig": { "access": "public" },
  "os": ["darwin"],
  "cpu": ["arm64"],
  "bin": { "diffed-evals": "bin/diffed" }
}
EOF

# npx links the executable directly. No loader, lifecycle scripts or dependencies.
(cd "$stage/package" && npm pack --offline --ignore-scripts --silent --pack-destination "$stage")
mv "$stage/diffed-evals-$version.tgz" "$stage/$name.tgz"
if tar -xOzf "$stage/$name.tgz" | LC_ALL=C grep -aF "$HOME/" >/dev/null; then
  echo "Refusing to package local home paths" >&2
  exit 1
fi
tar -xOzf "$stage/$name.tgz" package/bin/diffed | cmp - target/release/diffed
mv "$stage/$name.tgz" target/dist/
(cd target && shasum -a 256 release/diffed "dist/$name.tgz" > dist/SHA256SUMS)
printf 'Binary    %s/target/release/diffed\nPackage   %s/target/dist/%s.tgz\n' "$PWD" "$PWD" "$name"
