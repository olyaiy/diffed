import { realpathSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

export async function fresh<T>(run: (dir: string) => Promise<T>) {
  const dir = realpathSync(mkdtempSync(tmpdir() + "/diffed-"));
  try {
    return await run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
export const sandbox = "/usr/bin/sandbox-exec";
export function profile(dir: string, executable: string, port?: number) {
  const q = JSON.stringify;
  return `(version 1)
 (allow default)
 (deny network* file-read* file-write*)
 (import "dyld-support.sb")
 (allow file-read-metadata)
 (allow file-read* (literal "/" "/private" "/private/tmp" "/Users" "/private/var" "/private/var/folders") (subpath "/private/var/db/timezone"))
 (allow file-read* (subpath "/System/Library") (subpath "/usr/lib") (subpath "/usr/bin") (subpath "/usr/share") (subpath "/bin") (subpath "/private/var/db/dyld") (subpath "/System/Volumes/Preboot") (subpath "/Library/Apple") (literal "/dev/urandom" "/dev/random") (subpath ${q(executable)}))
 (allow file-read* file-write* (subpath ${q(dir)}) (literal "/dev/null"))
 ${port ? `(allow network-outbound (remote ip "localhost:${port}"))` : ""}`;
}
export function probe(policy: string) {
  const p = spawnSync(
    sandbox,
    ["-p", policy, "/bin/cat", realpathSync("package.json")],
    { env: { NODE_ENV: "test" } },
  );
  if (
    p.status !== 1 ||
    !p.stderr.toString().includes("Operation not permitted")
  )
    throw Error("filesystem sandbox unavailable");
}
export const clean = (dir: string) => ({
  NODE_ENV: "production" as const,
  HOME: dir,
  TMPDIR: dir,
  PATH: "/usr/bin:/bin",
  LANG: "en_US.UTF-8",
});
