import type { TorrentResult, TorrentScraper } from "../types/index.js";
import {
  parseQuality,
  parseCodec,
  qualityWeight,
} from "../utils/quality.js";

const BASE_URL = "https://eztv.re/api/get-torrents";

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

export const eztvScraper: TorrentScraper = {
  name: "EZTV",
  enabled: true,

  async searchMovie(): Promise<TorrentResult[]> {
    // EZTV is TV-only
    return [];
  },

  async searchTv(query, opts): Promise<TorrentResult[]> {
    try {
      // EZTV works best with IMDB ID, but also supports name search
      const params = new URLSearchParams({ limit: "20" });

      // Search by IMDB ID if available (passed via query as "tt1234567")
      if (query.startsWith("tt")) {
        params.set("imdb_id", query.replace("tt", ""));
      } else {
        // EZTV doesn't have a great text search, so we use page iteration
        params.set("page", "1");
      }

      const res = await fetch(`${BASE_URL}?${params}`, {
        signal: (AbortSignal as any).timeout?.(10000),
      });
      if (!res.ok) return [];

      const json = await res.json() as any;
      const torrents: EZTVTorrent[] = json?.torrents ?? [];

      // Filter by season/episode if specified
      let filtered = torrents;
      if (opts?.season !== undefined) {
        filtered = filtered.filter(
          (t) => parseInt(t.season) === opts.season,
        );
      }
      if (opts?.episode !== undefined) {
        filtered = filtered.filter(
          (t) => parseInt(t.episode) === opts.episode,
        );
      }

      // If not searching by IMDB, filter by query name
      if (!query.startsWith("tt")) {
        const lowerQuery = query.toLowerCase();
        filtered = filtered.filter((t) =>
          t.title.toLowerCase().includes(lowerQuery),
        );
      }

      return filtered.map((t) => {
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
      });
    } catch {
      return [];
    }
  },
};
