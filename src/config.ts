import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { homedir } from "os";

export const JAMNS_DIR = join(homedir(), ".jamns");
const envPath = join(JAMNS_DIR, ".env");

// Load ~/.jamns/.env if it exists (supplements process env)
if (existsSync(envPath)) {
  const lines = readFileSync(envPath, "utf-8").split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

function env(key: string, required = true): string {
  const val = process.env[key];
  if (!val && required) {
    throw new Error(`Missing required env var: ${key}`);
  }
  return val ?? "";
}

export interface Config {
  tmdbApiKey: string;
  anthropicApiKey: string;
  databaseUrl: string;
  directUrl: string;
  openSubtitlesApiKey: string;
  openSubtitlesUsername: string;
  openSubtitlesPassword: string;
  defaultRegion: string;
  defaultLanguage: string;
}

let _config: Config | null = null;

export function getConfig(): Config {
  if (_config) return _config;

  _config = {
    tmdbApiKey: env("TMDB_API_KEY"),
    anthropicApiKey: env("ANTHROPIC_API_KEY"),
    databaseUrl: env("DATABASE_URL"),
    directUrl: env("DIRECT_URL"),
    openSubtitlesApiKey: env("OPENSUBTITLES_API_KEY", false),
    openSubtitlesUsername: env("OPENSUBTITLES_USERNAME", false),
    openSubtitlesPassword: env("OPENSUBTITLES_PASSWORD", false),
    defaultRegion: env("REGION", false) || "US",
    defaultLanguage: env("LANGUAGE", false) || "en",
  };

  return _config;
}

export function getMissingKeys(): string[] {
  const required = [
    "TMDB_API_KEY",
    "ANTHROPIC_API_KEY",
    "DATABASE_URL",
    "DIRECT_URL",
  ];
  return required.filter((k) => !process.env[k]);
}

export function isFirstRun(): boolean {
  return getMissingKeys().length > 0;
}
