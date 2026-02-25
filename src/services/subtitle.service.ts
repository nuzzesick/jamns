import { getConfig } from "../config.js";
import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import { JAMNS_DIR } from "../config.js";

const BASE_URL = "https://api.opensubtitles.com/api/v1";
const CACHE_DIR = join(JAMNS_DIR, "subtitles");

let jwtToken: string | null = null;
let lastError: string | null = null;

function getHeaders(withAuth = false): Record<string, string> {
  const config = getConfig();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "Api-Key": config.openSubtitlesApiKey,
    "User-Agent": "Jamns v0.1.0",
  };
  if (withAuth && jwtToken) {
    headers["Authorization"] = `Bearer ${jwtToken}`;
  }
  return headers;
}

async function login(): Promise<boolean> {
  const config = getConfig();
  if (!config.openSubtitlesUsername || !config.openSubtitlesPassword) return false;

  try {
    const res = await fetch(`${BASE_URL}/login`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({
        username: config.openSubtitlesUsername,
        password: config.openSubtitlesPassword,
      }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as any;
    jwtToken = data.token ?? null;
    return !!jwtToken;
  } catch {
    return false;
  }
}

async function fetchAndCache(downloadLink: string | undefined, cachePath: string): Promise<string | null> {
  if (!downloadLink) {
    lastError = "No download link in response";
    return null;
  }

  const subRes = await fetch(downloadLink, {
    signal: (AbortSignal as any).timeout?.(15000),
  });
  if (!subRes.ok) {
    lastError = `Subtitle file download failed (${subRes.status})`;
    return null;
  }

  let content = await subRes.text();

  // Convert SRT to VTT for HTML5 video
  if (!content.startsWith("WEBVTT")) {
    content = srtToVtt(content);
  }

  // Cache it
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(cachePath, content, "utf-8");

  return cachePath;
}

interface SubtitleResult {
  fileId: number;
  language: string;
  release: string;
  downloadCount: number;
  hearingImpaired: boolean;
}

function srtToVtt(srt: string): string {
  let vtt = "WEBVTT\n\n" + srt
    .replace(/\r\n/g, "\n")
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  // Remove SRT sequence numbers (lines that are just a number before a timestamp)
  vtt = vtt.replace(/^\d+\n(?=\d{2}:\d{2}:\d{2})/gm, "");
  return vtt;
}

export const subtitleService = {
  isAvailable(): boolean {
    try {
      return !!getConfig().openSubtitlesApiKey;
    } catch {
      return false;
    }
  },

  async search(opts: {
    imdbId?: string;
    tmdbId?: number;
    query?: string;
    language?: string;
    season?: number;
    episode?: number;
  }): Promise<SubtitleResult[]> {
    if (!this.isAvailable()) return [];

    try {
      const params = new URLSearchParams();
      if (opts.imdbId) params.set("imdb_id", opts.imdbId.replace("tt", ""));
      else if (opts.tmdbId) params.set("tmdb_id", String(opts.tmdbId));
      else if (opts.query) params.set("query", opts.query);

      params.set("languages", opts.language ?? "en");

      if (opts.season !== undefined) params.set("season_number", String(opts.season));
      if (opts.episode !== undefined) params.set("episode_number", String(opts.episode));

      params.set("order_by", "download_count");
      params.set("order_direction", "desc");

      const res = await fetch(`${BASE_URL}/subtitles?${params}`, {
        headers: getHeaders(),
        signal: (AbortSignal as any).timeout?.(10000),
      });
      if (!res.ok) return [];

      const data = (await res.json()) as any;
      const results: SubtitleResult[] = [];

      for (const item of data.data ?? []) {
        const file = item.attributes?.files?.[0];
        if (!file) continue;
        results.push({
          fileId: file.file_id,
          language: item.attributes?.language ?? "en",
          release: item.attributes?.release ?? "",
          downloadCount: item.attributes?.download_count ?? 0,
          hearingImpaired: item.attributes?.hearing_impaired ?? false,
        });
      }

      return results;
    } catch {
      return [];
    }
  },

  async download(fileId: number): Promise<string | null> {
    if (!this.isAvailable()) return null;

    // Check cache first
    const cachePath = join(CACHE_DIR, `${fileId}.vtt`);
    if (existsSync(cachePath)) {
      return cachePath;
    }

    try {
      // Try download with just API key (no login needed for free tier, 5/day)
      const res = await fetch(`${BASE_URL}/download`, {
        method: "POST",
        headers: getHeaders(false),
        body: JSON.stringify({ file_id: fileId }),
        signal: (AbortSignal as any).timeout?.(10000),
      });

      if (res.ok) {
        const data = (await res.json()) as any;
        return await fetchAndCache(data.link, cachePath);
      }

      // API-key-only failed — check if rate limited
      const body = await res.json().catch(() => ({})) as any;
      if (res.status === 406) {
        lastError = `Daily subtitle limit reached (resets ${body.reset_time_utc || "in ~24h"})`;
        return null;
      }

      // Try with login
      if (!jwtToken) {
        const loggedIn = await login();
        if (!loggedIn) {
          lastError = "OpenSubtitles login failed — check username/password in .env";
          return null;
        }
      }

      const res2 = await fetch(`${BASE_URL}/download`, {
        method: "POST",
        headers: getHeaders(true),
        body: JSON.stringify({ file_id: fileId }),
        signal: (AbortSignal as any).timeout?.(10000),
      });

      if (!res2.ok) {
        const body2 = await res2.json().catch(() => ({})) as any;
        if (res2.status === 406) {
          lastError = `Daily subtitle limit reached (resets ${body2.reset_time_utc || "in ~24h"})`;
        } else {
          lastError = `Subtitle download failed (${res2.status})`;
        }
        return null;
      }

      const data2 = (await res2.json()) as any;
      return await fetchAndCache(data2.link, cachePath);
    } catch {
      lastError = "Subtitle download error";
      return null;
    }
  },

  async searchAndDownload(opts: {
    imdbId?: string;
    tmdbId?: number;
    query?: string;
    language?: string;
    season?: number;
    episode?: number;
  }): Promise<string | null> {
    lastError = null;
    const results = await this.search(opts);
    if (results.length === 0) {
      lastError = "No subtitles found on OpenSubtitles";
      return null;
    }

    // Pick best result (first = highest download count)
    return this.download(results[0].fileId);
  },

  getLastError(): string | null {
    return lastError;
  },
};
