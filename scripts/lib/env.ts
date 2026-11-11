import { loadEnvConfig } from "@next/env";

// Load .env.local the same way Next does, so scripts and the app share one file.
loadEnvConfig(process.cwd());

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.local and fill it in.`);
  return value;
}
