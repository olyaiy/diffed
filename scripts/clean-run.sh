#!/bin/bash
# Generates one design with a clean Claude Code, so the only difference between
# a plain run and a skill run is the skill.
#
#   scripts/clean-run.sh <empty-workdir> <prompt.txt> [skill-dir] [skill-arguments]
#
# For a skill command, put the starting index.html in the workdir, write the command as the
# user would type it in prompt.txt ("/impeccable polish index.html"), and pass the
# arguments ("polish index.html"); ingest with --command polish.
#
# Then upload it:  npm run ingest -- --example <id> --skill <id|plain> --src <workdir>/index.html
# It reads the model from <workdir>.log.jsonl, and the prompt and skill version from
# <workdir>.run.json. This script saves both.
#
# What keeps it clean:
# - CLAUDE_CONFIG_DIR: a config folder used only for these runs (default ~/diffed-runs/config).
#   Sign in to it once:  CLAUDE_CONFIG_DIR=~/diffed-runs/config claude /login
# - --safe-mode: no synced account skills or plugins, no CLAUDE.md, hooks or memory.
# - CLAUDE_CODE_DISABLE_BUNDLED_SKILLS: no built-in skills (one of them is a design guide).
# - --strict-mcp-config, --tools: no MCP servers; only file and shell tools.
# - Keep workdirs outside any project, so no CLAUDE.md is found in a parent folder.
#
# Safe mode also stops skills loading the normal way, so a skill run gets the text the
# Skill tool would insert on invocation: the skill's base directory plus its SKILL.md.
# The run can read the skill's other files from that directory as usual.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(cd "$1" && pwd)"
PROMPT="$2"
SKILL_DIR="${3:-}"
SKILL_ARGS="${4:-}"
CONFIG="${DIFFED_CLAUDE_CONFIG:-$HOME/diffed-runs/config}"
MODEL="${DIFFED_MODEL:-claude-opus-5-5}"

EXTRA=()
if [ -n "$SKILL_DIR" ]; then
  SKILL_DIR="$(cd "$SKILL_DIR" && pwd)"
  NAME="$(basename "$SKILL_DIR")"
  # The run can execute the skill's scripts, so stop here if they show signs of malware.
  "$REPO/node_modules/.bin/tsx" "$REPO/scripts/scan-skill.ts" "$SKILL_DIR"
  INVOKED="$WORK.invoked.md"
  {
    echo "The \`$NAME\` skill is installed in this project and has been invoked for this task."
    [ -n "$SKILL_ARGS" ] && echo "It was invoked with arguments: $SKILL_ARGS"
    echo "Base directory for this skill: $SKILL_DIR"
    echo "Files it mentions (reference/..., scripts/...) are relative to that directory; read them with the Read tool when the instructions call for it."
    echo
    cat "$SKILL_DIR/SKILL.md"
  } > "$INVOKED"
  EXTRA=(--append-system-prompt-file "$INVOKED")
fi

# Before the run, so nothing the run does to the skill's files can change the record.
"$REPO/node_modules/.bin/tsx" "$REPO/scripts/record-run.ts" "$WORK.run.json" "$PROMPT" "$SKILL_DIR"

PROMPT_TEXT="$(cat "$PROMPT")"
cd "$WORK"
CLAUDE_CODE_DISABLE_BUNDLED_SKILLS=1 CLAUDE_CONFIG_DIR="$CONFIG" claude -p "$PROMPT_TEXT" \
  --model "$MODEL" \
  --safe-mode --strict-mcp-config --no-session-persistence \
  --tools "Read,Write,Edit,Bash,Glob,Grep" \
  --permission-mode acceptEdits --allowedTools "Read Write Edit Bash Glob Grep" \
  ${EXTRA[@]+"${EXTRA[@]}"} \
  --output-format stream-json --verbose > "$WORK.log.jsonl"
echo "Done. Log: $WORK.log.jsonl"
