import type { TorrentResult, TorrentScraper } from "../types/index.js";
import { parseQuality, parseCodec, qualityWeight } from "../utils/quality.js";

const BASE_URL = "https://yts.torrentbay.st/api/v2";
const TRACKERS = [
  "udp://open.demonii.com:1337/announce",
  "udp://tracker.openbittorrent.com:80",
  "udp://tracker.coppersurfer.tk:6969",
  "udp://glotorrents.pw:6969/announce",
  "udp://tracker.opentrackr.org:1337/announce",
  "udp://torrent.gresille.org:80/announce",
  "udp://p4p.arenabg.com:1337",
  "udp://tracker.leechers-paradise.org:6969",
];

function buildMagnet(hash: string, title: string): string {
  const encodedTitle = encodeURIComponent(title);
  const trackerParams = TRACKERS.map((t) => `&tr=${encodeURIComponent(t)}`).join("");
  return `magnet:?xt=urn:btih:${hash}&dn=${encodedTitle}${trackerParams}`;
}

interface YTSMovie {
  id: number;
  title: string;
  year: number;
  rating: number;
  torrents: YTSTorrent[];
}

interface YTSTorrent {
  url: string;
  hash: string;
  quality: string;
  type: string;
  seeds: number;
  peers: number;
  size: string;
  size_bytes: number;
  date_uploaded: string;
}

export const ytsScraper: TorrentScraper = {
  name: "YTS",
  enabled: true,

  async searchMovie(query, opts): Promise<TorrentResult[]> {
    try {
      const params = new URLSearchParams({ query_term: query, limit: "5" });
      if (opts?.imdbId) params.set("query_term", opts.imdbId);

      const res = await fetch(`${BASE_URL}/list_movies.json?${params}`, {
        signal: (AbortSignal as any).timeout?.(10000),
      });
      if (!res.ok) return [];

      const json = await res.json() as any;
      const movies: YTSMovie[] = json?.data?.movies ?? [];

      const results: TorrentResult[] = [];
      for (const movie of movies) {
        if (!movie.torrents) continue;
        for (const t of movie.torrents) {
          const fullTitle = `${movie.title} (${movie.year}) [${t.quality}] [${t.type}]`;
          const quality = parseQuality(t.quality);
          results.push({
            title: fullTitle,
            magnetUri: buildMagnet(t.hash, `${movie.title} (${movie.year}) [${t.quality}]`),
            infoHash: t.hash.toLowerCase(),
            seeds: t.seeds,
            leeches: t.peers,
            size: t.size,
            sizeBytes: t.size_bytes,
            quality,
            source: "YTS",
            uploadDate: t.date_uploaded,
            codec: parseCodec(fullTitle),
            score: (t.seeds * 2) + (qualityWeight(quality) * 100) + 50, // YTS trusted bonus
          });
        }
      }

      return results;
    } catch {
      return [];
    }
  },

  async searchTv(): Promise<TorrentResult[]> {
    // YTS is movie-only
    return [];
  },
};
