import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname } from "node:path";

/** The folder a run worked in. clean-run.sh saves its files next to it, as <workdir>.log.jsonl and <workdir>.run.json. */
export function workFolder(src: string): string {
  return statSync(src).isDirectory() ? src : dirname(src);
}

export function runLogFor(src: string): string | null {
  const log = `${workFolder(src)}.log.jsonl`;
  return existsSync(log) ? log : null;
}

/** Every model that wrote a reply in a Claude Code stream-json log. */
export function modelsInLog(path: string): string[] {
  const models = new Set<string>();
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.includes('"assistant"')) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue; // a run that was stopped can leave half a line
    }
    const model = entry.type === "assistant" ? entry.message?.model : undefined;
    // Claude Code writes its own error messages as "<synthetic>".
    if (typeof model === "string" && !model.startsWith("<")) models.add(model.replace(/\[.*\]$/, ""));
  }
  return [...models];
}
