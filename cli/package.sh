#!/bin/bash
# Build a private, self-contained npm tarball. Nothing is downloaded by npm or published.
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$(uname -s)-$(uname -m)" != Darwin-arm64 ]]; then
  echo "This build requires Apple Silicon macOS." >&2
  exit 1
fi

cargo build --locked --release --target-dir target
version="$(target/release/diffed --version)"
name="diffed-cli-${version}-darwin-arm64"
mkdir -p target/dist
stage="$(mktemp -d "$PWD/target/dist/.pack.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/package/bin"
install -m 755 target/release/diffed "$stage/package/bin/diffed"
cat > "$stage/package/package.json" <<EOF
{
  "name": "@diffed-local/cli",
  "version": "$version",
  "private": true,
  "os": ["darwin"],
  "cpu": ["arm64"],
  "bin": { "diffed": "bin/diffed" }
}
EOF

# npx links the executable directly. No loader, lifecycle scripts or dependencies.
COPYFILE_DISABLE=1 tar -czf "$stage/$name.tgz" -C "$stage" package
tar -xOzf "$stage/$name.tgz" package/bin/diffed | cmp - target/release/diffed
mv "$stage/$name.tgz" target/dist/
(cd target && shasum -a 256 release/diffed "dist/$name.tgz" > dist/SHA256SUMS)
printf 'Binary    %s/target/release/diffed\nPackage   %s/target/dist/%s.tgz\n' "$PWD" "$PWD" "$name"
