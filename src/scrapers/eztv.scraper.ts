import type { TorrentResult, TorrentScraper } from "../types/index.js";
import {
  parseQuality,
  parseCodec,
  qualityWeight,
} from "../utils/quality.js";

const BASE_URL = "https://eztvx.to/api/get-torrents";
const MAX_PAGES = 5;
const PAGE_LIMIT = 100;

interface EZTVTorrent {
  id: number;
  hash: string;
  filename: string;
  title: string;
  imdb_id: string;
  season: string;
  episode: string;
  seeds: number;
  peers: number;
  size_bytes: string;
  magnet_url: string;
  date_released_unix: number;
}

function formatSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

function toTorrentResult(t: EZTVTorrent): TorrentResult {
  const sizeBytes = parseInt(t.size_bytes) || 0;
  const quality = parseQuality(t.filename || t.title);

  return {
    title: t.title || t.filename,
    magnetUri: t.magnet_url,
    infoHash: t.hash.toLowerCase(),
    seeds: t.seeds,
    leeches: t.peers,
    size: formatSize(sizeBytes),
    sizeBytes,
    quality,
    source: "EZTV",
    uploadDate: t.date_released_unix
      ? new Date(t.date_released_unix * 1000).toISOString().split("T")[0]
      : undefined,
    codec: parseCodec(t.filename || t.title),
    score: (t.seeds * 2) + (qualityWeight(quality) * 100),
  };
}

async function fetchPage(imdbId: string, page: number): Promise<{ torrents: EZTVTorrent[]; totalPages: number }> {
  const params = new URLSearchParams({
    imdb_id: imdbId.replace("tt", ""),
    limit: String(PAGE_LIMIT),
    page: String(page),
  });

  const res = await fetch(`${BASE_URL}?${params}`, {
    signal: (AbortSignal as any).timeout?.(10000),
  });
  if (!res.ok) return { torrents: [], totalPages: 0 };

  const json = await res.json() as any;
  const torrents: EZTVTorrent[] = json?.torrents ?? [];
  const totalCount: number = json?.torrents_count ?? 0;
  const totalPages = Math.ceil(totalCount / PAGE_LIMIT);

  return { torrents, totalPages };
}

export const eztvScraper: TorrentScraper = {
  name: "EZTV",
  enabled: true,

  async searchMovie(): Promise<TorrentResult[]> {
    // EZTV is TV-only
    return [];
  },

  async searchTv(query, opts): Promise<TorrentResult[]> {
    try {
      const imdbId = opts?.imdbId;

      // EZTV requires IMDB ID for reliable search
      if (!imdbId) return [];

      const needSeason = opts?.season !== undefined;
      const needEpisode = opts?.episode !== undefined;
      const collected: TorrentResult[] = [];

      for (let page = 1; page <= MAX_PAGES; page++) {
        const { torrents, totalPages } = await fetchPage(imdbId, page);
        if (torrents.length === 0) break;

        // Filter by season/episode
        let matching = torrents;
        if (needSeason) {
          matching = matching.filter(t => parseInt(t.season) === opts!.season);
        }
        if (needEpisode) {
          matching = matching.filter(t => parseInt(t.episode) === opts!.episode);
        }

        collected.push(...matching.map(toTorrentResult));

        // If we found results for the target episode, no need to keep paging
        if (collected.length > 0 && needEpisode) break;

        // No more pages
        if (page >= totalPages) break;
      }

      return collected;
    } catch {
      return [];
    }
  },
};
