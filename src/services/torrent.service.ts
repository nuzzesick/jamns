import { scrapers } from "../scrapers/index.js";
import { extractInfoHash } from "../utils/quality.js";
import type { TorrentResult, TorrentsByQuality } from "../types/index.js";

function dedup(results: TorrentResult[]): TorrentResult[] {
  const seen = new Map<string, TorrentResult>();

  for (const r of results) {
    const hash = r.infoHash || extractInfoHash(r.magnetUri);
    const existing = seen.get(hash);
    if (!existing || r.seeds > existing.seeds) {
      seen.set(hash, { ...r, infoHash: hash });
    }
  }

  return Array.from(seen.values());
}

function groupByQuality(results: TorrentResult[]): TorrentsByQuality {
  const groups: TorrentsByQuality = {
    "4K": [],
    "1080p": [],
    "720p": [],
    "480p": [],
    unknown: [],
  };

  for (const r of results) {
    groups[r.quality].push(r);
  }

  // Sort each group by score descending
  for (const key of Object.keys(groups) as (keyof TorrentsByQuality)[]) {
    groups[key].sort((a, b) => b.score - a.score);
  }

  return groups;
}

export const torrentService = {
  async searchMovie(
    title: string,
    opts?: { year?: number; imdbId?: string },
  ): Promise<TorrentResult[]> {
    const enabledScrapers = scrapers.filter((s) => s.enabled);

    const allResults = await Promise.allSettled(
      enabledScrapers.map((s) => s.searchMovie(title, opts)),
    );

    const merged: TorrentResult[] = [];
    for (const result of allResults) {
      if (result.status === "fulfilled") {
        merged.push(...result.value);
      }
    }

    const unique = dedup(merged);
    unique.sort((a, b) => b.score - a.score);
    return unique;
  },

  async searchTv(
    title: string,
    opts?: { season?: number; episode?: number; imdbId?: string },
  ): Promise<TorrentResult[]> {
    const enabledScrapers = scrapers.filter((s) => s.enabled);

    // For EZTV, pass IMDB ID as query if available
    const allResults = await Promise.allSettled(
      enabledScrapers.map((s) => {
        const query = s.name === "EZTV" && opts?.imdbId ? opts.imdbId : title;
        return s.searchTv(query, opts);
      }),
    );

    const merged: TorrentResult[] = [];
    for (const result of allResults) {
      if (result.status === "fulfilled") {
        merged.push(...result.value);
      }
    }

    const unique = dedup(merged);
    unique.sort((a, b) => b.score - a.score);
    return unique;
  },

  groupByQuality,
};
