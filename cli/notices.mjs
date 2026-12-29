// Build-time only. Collect the license files shipped with the exact Cargo
// artifacts for this target, including build dependencies and proc macros.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const crates = new Map();
for (const line of readFileSync(0, "utf8").trim().split("\n")) {
  const artifact = JSON.parse(line);
  if (artifact.reason !== "compiler-artifact" || artifact.manifest_path === resolve("Cargo.toml")) continue;
  const name = artifact.package_id.split("#").at(-1);
  if (!/^[\w-]+@[\w.+-]+$/.test(name)) throw new Error("Unexpected Cargo package ID");
  crates.set(name, dirname(artifact.manifest_path));
}

const licenses = new Map();
for (const [name, dir] of [...crates].sort()) {
  const files = readdirSync(dir).filter(file => /^(LICENSE|COPYING|NOTICE)([.-]|$)/i.test(file)).sort();
  if (!files.length && /^objc2-core-(foundation|services)@0\.3\.2$/.test(name)) {
    // Both crates declare Zlib OR Apache-2.0 OR MIT but omit the license
    // files from the crates.io tarballs. Include the Apache 2.0 terms.
    files.push(resolve("vendor/frontend-design/LICENSE.txt"));
  }
  if (!files.length) throw new Error("Missing license for " + name);
  for (const file of files) {
    const text = readFileSync(resolve(dir, file), "utf8").trimEnd();
    if (!text) throw new Error("Empty license for " + name);
    if (!licenses.has(text)) licenses.set(text, new Set());
    licenses.get(text).add(name);
  }
}
if (!crates.has("bouncer-cli@0.1.0") || !crates.has("skillguard@0.1.6")) {
  throw new Error("Missing scanner dependencies in Cargo build output");
}
console.log("Diffed · Third-party notices for the macOS build");
for (const [text, names] of licenses) {
  console.log("\n----------------------------------------\n" + [...names].join(", ") + "\n\n" + text);
}
