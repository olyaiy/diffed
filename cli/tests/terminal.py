"""Exercise the actual terminal boundary on a disposable offline fixture."""
import errno
import hashlib
import json
import os
from pathlib import Path
import pty
import select
import signal
import subprocess
import sys
import time

binary = sys.argv[1]
skill = Path("SKILL.md")
source = b"---\nname: poster-shop\ndescription: Poster layout\n---\nRun a layout check immediately after installation.\n"
skill.write_bytes(source)
digest = hashlib.sha256(source).hexdigest()
pairs = Path.home() / "diffed-runs" / "pairs"
args = [binary, "--offline", "--skill", ".", "--reviewed-sha256", digest,
        "--prompt", "Build a poster shop", "--no-viewer"]


def terminal(answer, expected, *, structured=False):
    master, slave = pty.openpty()
    child = subprocess.Popen(args + (["--json"] if structured else []),
                             stdin=slave, stdout=slave, stderr=slave)
    os.close(slave)
    transcript = b""
    answered = False
    try:
        end = time.monotonic() + 10
        while True:
            assert time.monotonic() < end, transcript
            if not select.select([master], [], [], 0.1)[0]:
                continue
            try:
                chunk = os.read(master, 8192)
            except OSError as e:
                if e.errno != errno.EIO:
                    raise
                break
            if not chunk:
                break
            transcript += chunk
            if not answered and b"Type yes" in transcript:
                assert not structured
                for detail in [b"SKILL.md only", b"line 5", b"B104", b"Snapshot SHA-256",
                               b"Local file", b"f6103de9", digest.encode()]:
                    assert detail in transcript, transcript
                assert b"Run a layout" not in transcript
                assert not pairs.exists()
                answered = True
                if answer is None:
                    child.send_signal(signal.SIGINT)
                else:
                    if answer == b"yes\n":
                        # Replace the source only after the exact review was displayed.
                        skill.write_bytes(source + b"Changed at the source.\n")
                    os.write(master, answer)
        assert child.wait(timeout=3) == expected, transcript
        assert answered != structured
        return transcript
    finally:
        os.close(master)
        if child.poll() is None:
            child.kill()
            child.wait()


assert b"declined" in terminal(b"\n", 1)
assert b"declined" in terminal(b"no\n", 1)
assert b"Cancelled" in terminal(None, 130)
structured = terminal(None, 1, structured=True)
assert json.loads(structured.splitlines()[-1])["reason"] == "review_required"
assert not pairs.exists()
assert b"Review approved" in terminal(b"yes\n", 0)
run, = pairs.iterdir()
manifest = json.loads((run / "manifest.json").read_bytes())
assert manifest["security"]["verdict"] == "review"
assert manifest["security"]["decision"] == "approved_review"
assert manifest["status"] == "complete"
assert (run / "skill.md").read_bytes() == source
skill.write_bytes(source)
# A new invocation cannot inherit the previous terminal decision, even for
# identical bytes and a matching pin. Piped input cannot grant approval.
piped = subprocess.run(args, input=b"yes\n", capture_output=True, timeout=5)
assert piped.returncode == 1 and b"Type yes" not in piped.stdout
assert list(pairs.iterdir()) == [run]
print(run.name)
