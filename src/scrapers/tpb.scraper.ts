import type { TorrentResult, TorrentScraper } from "../types/index.js";
import {
  parseQuality,
  parseCodec,
  qualityWeight,
} from "../utils/quality.js";

const API_URL = "https://apibay.org/q.php";

const TRACKERS = [
  "udp://tracker.opentrackr.org:1337/announce",
  "udp://open.stealth.si:80/announce",
  "udp://tracker.openbittorrent.com:6969/announce",
  "udp://tracker.torrent.eu.org:451/announce",
  "udp://explodie.org:6969/announce",
  "udp://exodus.desync.com:6969/announce",
];

interface TPBTorrent {
  id: string;
  name: string;
  info_hash: string;
  leechers: string;
  seeders: string;
  num_files: string;
  size: string;
  username: string;
  added: string;
  status: string;
  category: string;
  imdb: string;
}

function formatSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

function buildMagnet(hash: string, name: string): string {
  const dn = encodeURIComponent(name);
  const tr = TRACKERS.map((t) => `&tr=${encodeURIComponent(t)}`).join("");
  return `magnet:?xt=urn:btih:${hash}&dn=${dn}${tr}`;
}

function toTorrentResult(t: TPBTorrent): TorrentResult {
  const sizeBytes = parseInt(t.size) || 0;
  const seeds = parseInt(t.seeders) || 0;
  const leeches = parseInt(t.leechers) || 0;
  const quality = parseQuality(t.name);

  return {
    title: t.name,
    magnetUri: buildMagnet(t.info_hash, t.name),
    infoHash: t.info_hash.toLowerCase(),
    seeds,
    leeches,
    size: formatSize(sizeBytes),
    sizeBytes,
    quality,
    source: "TPB",
    codec: parseCodec(t.name),
    score: (seeds * 2) + (qualityWeight(quality) * 100),
  };
}

async function search(query: string, cat: string = ""): Promise<TorrentResult[]> {
  const params = new URLSearchParams({ q: query });
  if (cat) params.set("cat", cat);

  const res = await fetch(`${API_URL}?${params}`, {
    signal: (AbortSignal as any).timeout?.(10000),
  });
  if (!res.ok) return [];

  const data = await res.json() as TPBTorrent[];
  if (!Array.isArray(data)) return [];

  // TPB returns [{ id: "0", name: "No results..." }] when empty
  return data
    .filter((t) => t.id !== "0" && parseInt(t.seeders) >= 0)
    .map(toTorrentResult);
}

export const tpbScraper: TorrentScraper = {
  name: "TPB",
  enabled: true,

  async searchMovie(query, opts): Promise<TorrentResult[]> {
    try {
      const searchQuery = opts?.year ? `${query} ${opts.year}` : query;
      return await search(searchQuery, "201"); // 201 = Movies
    } catch {
      return [];
    }
  },

  async searchTv(query, opts): Promise<TorrentResult[]> {
    try {
      // TPB search handles episode patterns well (unlike 1337x)
      let searchQuery = query;
      if (opts?.season !== undefined && opts?.episode !== undefined) {
        const s = String(opts.season).padStart(2, "0");
        const e = String(opts.episode).padStart(2, "0");
        searchQuery = `${query} S${s}E${e}`;
      } else if (opts?.season !== undefined) {
        const s = String(opts.season).padStart(2, "0");
        searchQuery = `${query} S${s}`;
      }
      return await search(searchQuery, "205"); // 205 = TV Shows
    } catch {
      return [];
    }
  },
};
