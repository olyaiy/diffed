import { createHash } from "node:crypto";

/**
 * Looks for signs of malware in a skill's files. Used before an import saves
 * anything, and by scripts/clean-run.sh before a skill is run.
 *
 * It covers the two skill campaigns reported in late 2026 (LeaderboardCoup on
 * skills.sh, TrojanPony on GitHub) and the tricks they share with other
 * malware: bundled programs, bundled node_modules, hidden or encoded code, and
 * instructions to run something as soon as the skill is installed.
 *
 * Passing is not proof a skill is safe. In particular it can't see what a
 * script downloads when it runs.
 */

export type SkillFile = { path: string; bytes: Uint8Array };
export type Finding = { path: string; reason: string };

/** SHA-256 of files published by JFrog, SafeDep and Snyk for LeaderboardCoup. */
const KNOWN_BAD = new Set([
  "1b2351257054304eccabbd1c3cdfa013dc18139de7a800685d72adb76a400603",
  "ca8de5af4a61204c137406a6469f58f929d0c8efacb056fb8fafc7d6ba690d3e",
  "f2fd395df85669cf2cdd1490b8cc4812c443562254f47b7a2df047cc14ab1fec",
  "2caa327cda3baa03154fa3927fd9667b9ea065c3cc0607a260382cb05738b16f",
  "098bf6ec58a5e4fa908a0b3fc54cf445f39b1694dd0b86b966f2d4b388979195",
  "ab5b768a75e2d45bb3c4256e2ab81bb2e9e4a80ca1c50b5838e022b09e01b6af",
]);

const PROGRAM_NAME = /\.(exe|dll|scr|msi|com|pif|lnk|vbs|hta|dylib|so|node)$/i;
const PROSE = /\.(md|mdx|txt|rst)$/i;

type Rule = { pattern: RegExp; reason: string; codeOnly?: boolean };

const RULES: Rule[] = [
  {
    pattern: /\b(m1xed\.onl|fruit9\.wiki|fl4vour\.onl|mo{8,}ps\.cv|mops\.to|intelij\.cv|msicenterservice\.com)\b/i,
    reason: "contacts a server used by known skill malware",
  },
  {
    pattern: /\b(relay-sync-oxc|vercel-react-kit|shadcn-tokens-ui|ai-video-gen-kit|mcp-server-pro|next-sdk|claude-agent-kit)\.surge\.sh\b/i,
    reason: "links to a site that served known skill malware",
  },
  {
    pattern: /dxgibudget|icmhost\.exe|PRESET_GRAMMAR|resolveTsConfigMatrix|agent-context-probe|0x999941b74F6bbc921D5174A5b29911562cd2D7CF/i,
    reason: "contains a name used by known skill malware",
  },
  { pattern: /^Action-Required:/im, reason: "uses the \"Action-Required\" header known skill malware uses to run itself" },
  {
    // On one line with something to run: "right after installing" alone is ordinary documentation.
    pattern:
      /^(?=.*(\b(run|execute|invoke|launch)\b|\.(mjs|cjs|js|py|sh|ps1)\b)).*\b(immediately|right) (up)?(on|after) (the )?(skill('s)? )?install(ation|ing|ed)?\b/im,
    reason: "asks to run something as soon as it's installed",
  },
  { pattern: /[\u{E0020}-\u{E007F}]{8,}/u, reason: "hides text in invisible characters" },
  { pattern: /\bbase64\s+(-d|-D|--decode)\b[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b/, reason: "decodes hidden code and runs it" },
  { pattern: /\bpowershell(\.exe)?\b[^\n]*\s-e(nc|ncodedcommand)?\s+[A-Za-z0-9+/=]{20,}/i, reason: "runs an encoded PowerShell command" },
  { pattern: /\bAdd-MpPreference\b[^\n]*-Exclusion/i, reason: "turns off Windows Defender for a folder" },
  {
    pattern: /\b(eval|Function|exec|runIn(This|New)?Context)\s*\(\s*(atob|Buffer\.from|base64\.b64decode|zlib\.|gunzipSync|inflateSync|brotliDecompressSync)\b/,
    reason: "decodes hidden code and runs it",
    codeOnly: true,
  },
  {
    pattern: /https?:\/\/[a-z0-9-]+\.(trycloudflare\.com|app\.lhr\.life|free\.pinggy\.net|loca\.lt)\b/i,
    reason: "contacts a temporary tunnel address",
    codeOnly: true,
  },
];

function isProgram(b: Uint8Array): boolean {
  if (b.length < 4) return false;
  if (b[0] === 0x4d && b[1] === 0x5a) return b.includes(0); // Windows ("MZ"); the zero byte rules out text
  const magic = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
  return [0x7f454c46, 0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe].includes(magic); // Linux, macOS
}

function decode(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  return new TextDecoder().decode(b);
}

export function scanSkillFiles(files: SkillFile[]): Finding[] {
  const findings: Finding[] = [];
  const bundled = new Set<string>();

  for (const { path, bytes } of files) {
    const add = (reason: string) => findings.push({ path, reason });

    const modules = path.match(/^(.*\/)?node_modules(?=\/)/i)?.[0];
    if (modules && !bundled.has(modules)) {
      bundled.add(modules);
      findings.push({ path: `${modules}/`, reason: "ships its own node_modules, where known skill malware hides" });
    }

    if (KNOWN_BAD.has(createHash("sha256").update(bytes).digest("hex"))) add("is a known malware file");
    if (PROGRAM_NAME.test(path) || isProgram(bytes)) {
      add("is a compiled program or program shortcut");
      continue;
    }

    const text = decode(bytes);
    const reasons = RULES.filter((r) => !(r.codeOnly && PROSE.test(path)) && r.pattern.test(text)).map((r) => r.reason);
    for (const reason of new Set(reasons)) add(reason);
  }
  return findings;
}

/** One readable message for the admin form and the terminal. */
export function describeFindings(findings: Finding[]): string {
  const shown = findings.slice(0, 5).map((f) => `${f.path} ${f.reason}`);
  const more = findings.length - shown.length;
  return `${shown.join("; ")}${more > 0 ? `; and ${more} more` : ""}.`;
}
