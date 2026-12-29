"""Alternate two release builds in fresh processes. Never submit a prompt."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import statistics
import subprocess
import sys
import tempfile
import time

LOCAL = b"---\nname: zine-style\ndescription: Design an editorial homepage\n---\nUse expressive typography and one accent color.\n"
GITHUB = "https://github.com/anthropics/skills/tree/41bbe19d1a1a7eaab5e7bb9050a417e5c6cffc8f/skills/frontend-design"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("baseline", type=Path)
parser.add_argument("candidate", type=Path)
parser.add_argument("--pairs", type=int)
parser.add_argument("--mode", choices=["offline", "live-check", "github", "install"], default="offline",
                    help="Use .tgz inputs for install. Only github and live-check need internet.")
options = parser.parse_args()
if options.pairs is not None and options.pairs < 1:
    parser.error("--pairs must be positive")
mode = options.mode
count = options.pairs or {"offline": 30, "live-check": 3, "github": 3, "install": 10}[mode]
sources = {"offline": ["bundled", "local"], "live-check": ["bundled"],
           "github": ["github"], "install": ["install"]}[mode]
builds = {"baseline": options.baseline.resolve(strict=True), "candidate": options.candidate.resolve(strict=True)}


def measure(build, source, folder):
    command = [builds[build], "check", "--json"]
    env = {"HOME": os.environ["HOME"], "PATH": os.environ["PATH"]}
    if source == "install":
        # Each trial gets a new npm cache, home and working directory. The
        # offline tarball is already on disk, so registry transfer is excluded.
        command = ["npx", "--offline", "--no-update-notifier", "--ignore-scripts", "--yes",
                   "--package=" + str(builds[build]), "diffed-evals", "--version"]
        env.update(HOME=folder, npm_config_cache=str(Path(folder) / "cache"))
    elif source == "github":
        command = [builds[build], "inspect", "--json", "--skill", GITHUB]
    elif mode == "offline":
        command.append("--offline")
        if source == "local":
            (Path(folder) / "SKILL.md").write_bytes(LOCAL)
            command.extend(["--skill", folder])
            if build == "baseline":
                command.extend(["--reviewed-sha256", hashlib.sha256(LOCAL).hexdigest()])
    start = time.perf_counter_ns()
    received = None
    with subprocess.Popen(command, cwd=folder, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE) as child:
        events = []
        for line in child.stdout:
            received = time.perf_counter_ns()
            if source == "install":
                assert line.strip() == b"0.2.0"
            else:
                events.append(json.loads(line))
        status = child.wait()
        if status != 0 or received is None:
            # Preserve the failed side of a pair. Never retry a billing denial
            # or count time to failure as a successful readiness measurement.
            message = events[-1].get("message") if events else None
            print(json.dumps(dict(source=source, build=build, exit=status,
                                  failed=True, error=message or "No successful result")), flush=True)
            raise SystemExit(f"{mode} {source} {build} failed (exit {status}). Stopping without retry.")
    row = dict(source=source, build=build, ms=(received - start) / 1e6)
    if source != "install":
        scans = [e for e in events if e["event"] == "security"]
        assert len(scans) == int(build == "candidate")
        if scans:
            assert scans[0]["verdict"] == "pass" and scans[0]["decision"] == "allow"
        if source == "github":
            assert events[-1]["event"] == "inspected"
            assert events[-1]["skill"]["source"] == GITHUB
            if scans:
                row["fetch_ms"] = scans[0]["github_fetch_ms"]
        else:
            assert events[-1]["event"] == "checked" and events[-1]["prompts_sent"] == 0
            assert events[-1]["included_usage_verified"] == (mode == "live-check")
            assert sum(e.get("stage") == "ready" for e in events) == 2
            row["setup_ms"] = min(e["elapsed_ms"] for e in events if e.get("stage") == "starting")
            row["ready_ms"] = max(e["elapsed_ms"] for e in events if e.get("stage") == "ready")
    return row


rows = []
for i in range(count):
    order = 1 if i % 2 == 0 else -1
    for source in sources[::order]:
        for build in list(builds)[::order]:
            with tempfile.TemporaryDirectory(prefix="diffed-bench-") as folder:
                row = measure(build, source, folder)
                rows.append(row)
                print(json.dumps(row), flush=True)
for source in sources:
    for build in builds:
        samples = [r for r in rows if r["source"] == source and r["build"] == build]
        for metric in ("ms", "fetch_ms"):
            values = sorted(r[metric] for r in samples if metric in r)
            if values:
                print(source, build, metric, "n", len(values),
                      "median", round(statistics.median(values), 2),
                      "p95", round(values[math.ceil(0.95 * len(values)) - 1], 2), file=sys.stderr)
