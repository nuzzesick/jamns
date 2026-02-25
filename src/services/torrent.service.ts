import { scrapers } from "../scrapers/index.js";
import { extractInfoHash, titleWordOverlap, hasTvEpisodePattern } from "../utils/quality.js";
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

    // Post-search filtering: remove torrents that don't match the title
    // Try strict (50% overlap), then relaxed (30%), never fall back to unfiltered
    let filtered = unique.filter(r => titleWordOverlap(title, r.title) >= 0.5);
    if (filtered.length === 0) {
      filtered = unique.filter(r => titleWordOverlap(title, r.title) >= 0.3);
    }
    for (const r of filtered) {
      r.score += Math.round(titleWordOverlap(title, r.title) * 50);
    }
    filtered.sort((a, b) => b.score - a.score);
    return filtered;
  },

  async searchTv(
    title: string,
    opts?: { season?: number; episode?: number; imdbId?: string },
  ): Promise<TorrentResult[]> {
    const enabledScrapers = scrapers.filter((s) => s.enabled);

    const allResults = await Promise.allSettled(
      enabledScrapers.map((s) => s.searchTv(title, opts)),
    );

    const merged: TorrentResult[] = [];
    for (const result of allResults) {
      if (result.status === "fulfilled") {
        merged.push(...result.value);
      }
    }

    const unique = dedup(merged);

    // Post-search filtering: title overlap + episode pattern for TV
    // Try strict (50%), then relaxed (30%), never fall back to unfiltered
    let filtered = unique.filter(r => {
      if (titleWordOverlap(title, r.title) < 0.5) return false;
      if (opts?.season !== undefined || opts?.episode !== undefined) {
        if (!hasTvEpisodePattern(r.title, opts?.season, opts?.episode)) return false;
      }
      return true;
    });
    if (filtered.length === 0) {
      // Relaxed: lower title threshold, still require episode pattern
      filtered = unique.filter(r => {
        if (titleWordOverlap(title, r.title) < 0.3) return false;
        if (opts?.season !== undefined || opts?.episode !== undefined) {
          if (!hasTvEpisodePattern(r.title, opts?.season, opts?.episode)) return false;
        }
        return true;
      });
    }
    for (const r of filtered) {
      r.score += Math.round(titleWordOverlap(title, r.title) * 50);
    }
    filtered.sort((a, b) => b.score - a.score);
    return filtered;
  },

  groupByQuality,
};
