import { query } from "@anthropic-ai/claude-agent-sdk";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fresh, profile, probe, clean, sandbox } from "./isolate";
import { gateway, type Transport } from "./gateway";
import {
  settings,
  trace,
  skill,
  type Attempt,
  type snapshot,
} from "./protocol";

export async function generate(
  a: Attempt,
  files: ReturnType<typeof snapshot>,
  send: Transport,
) {
  return fresh(async (cwd) => {
    if (a.arm === "treatment") {
      const root = join(cwd, "config/skills", skill.name);
      mkdirSync(root, { recursive: true });
      for (const file of files)
        writeFileSync(join(root, file.path), file.bytes);
    }
    const abortController = new AbortController();
    const proxy = await gateway(send, abortController.signal, a);
    const timer = setTimeout(() => abortController.abort(), settings.timeoutMs);
    const log = trace(a);
    const env = {
      ...clean(cwd),
      HOME: join(cwd, "home"),
      CLAUDE_CODE_TMPDIR: cwd,
      CLAUDE_CONFIG_DIR: join(cwd, "config"),
      ANTHROPIC_API_KEY: proxy.token,
      ANTHROPIC_BASE_URL: "http://127.0.0.1:" + proxy.port,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      CLAUDE_CODE_DISABLE_BUNDLED_SKILLS: "1",
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
      CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(settings.maxOutput),
    };
    try {
      const { model, maxTurns, maxBudgetUsd, tools, system } = settings;
      const stream = query({
        prompt: a.prompt,
        options: {
          cwd,
          env,
          model,
          maxTurns,
          maxBudgetUsd,
          tools,
          skills: a.skills,
          abortController,
          systemPrompt: [system, a.instruction].filter(Boolean).join("\n"),
          strictMcpConfig: true,
          settingSources: ["user", "project"],
          persistSession: false,
          permissionMode: settings.permissionMode,
          thinking: { type: settings.thinking },
          spawnClaudeCodeProcess({ command, args, signal, env: opts }) {
            const binary = realpathSync(command);
            const policy = profile(cwd, binary, proxy.port);
            probe(policy);
            return spawn(sandbox, ["-p", policy, binary, ...args], {
              cwd,
              env: {
                ...env,
                CLAUDE_CODE_ENTRYPOINT: opts.CLAUDE_CODE_ENTRYPOINT,
              },
              signal,
              stdio: "pipe",
            });
          },
        },
      });
      for await (const m of stream) log.accept(m);
    } catch {
      a.issues.push(abortController.signal.aborted ? "timeout" : "sdk-error");
    } finally {
      clearTimeout(timer);
      abortController.abort();
      proxy.close();
    }
    return log.finish();
  });
}
