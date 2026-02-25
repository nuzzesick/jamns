import * as cheerio from "cheerio";
import type { TorrentResult, TorrentScraper } from "../types/index.js";
import {
  parseQuality,
  parseCodec,
  parseSize,
  qualityWeight,
} from "../utils/quality.js";

const MIRRORS = [
  "https://www.1337xx.to",
  "https://www.1337x.to",
  "https://www.1337x.st",
  "https://www.1337x.gd",
];

let workingBase: string | null = null;

async function fetchPage(url: string): Promise<string> {
  const res = await fetch(url, {
    signal: (AbortSignal as any).timeout?.(10000),
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function fetchWithMirrors(path: string): Promise<{ html: string; base: string }> {
  // Try the known working mirror first
  const mirrors = workingBase
    ? [workingBase, ...MIRRORS.filter(m => m !== workingBase)]
    : MIRRORS;

  for (const base of mirrors) {
    try {
      const html = await fetchPage(`${base}${path}`);
      workingBase = base;
      return { html, base };
    } catch {
      continue;
    }
  }
  throw new Error("All mirrors failed");
}

interface SearchResult {
  title: string;
  detailPath: string;
  seeds: number;
  leeches: number;
  size: string;
}

function parseSearchResults(html: string): SearchResult[] {
  const $ = cheerio.load(html);
  const results: SearchResult[] = [];

  $("table.table-list tbody tr").each((_i, row) => {
    const nameCell = $(row).find("td.coll-1.name a:nth-child(2)");
    const title = nameCell.text().trim();
    const href = nameCell.attr("href");
    const seeds = parseInt($(row).find("td.coll-2").text().trim()) || 0;
    const leeches = parseInt($(row).find("td.coll-3").text().trim()) || 0;
    const sizeCell = $(row).find("td.coll-4");
    sizeCell.find("span").remove();
    const size = sizeCell.text().trim();

    if (title && href) {
      results.push({ title, detailPath: href, seeds, leeches, size });
    }
  });

  return results;
}

async function getMagnetLink(detailPath: string): Promise<string | null> {
  try {
    const { html } = await fetchWithMirrors(detailPath);
    const $ = cheerio.load(html);
    const magnet = $("a[href^='magnet:']").first().attr("href");
    return magnet ?? null;
  } catch {
    return null;
  }
}

function toTorrentResults(
  batch: SearchResult[],
  magnets: PromiseSettledResult<string | null>[],
): TorrentResult[] {
  const results: TorrentResult[] = [];
  for (let i = 0; i < batch.length; i++) {
    const item = batch[i];
    const magnetResult = magnets[i];
    if (magnetResult.status !== "fulfilled" || !magnetResult.value) continue;

    const magnet = magnetResult.value;
    const quality = parseQuality(item.title);
    const hashMatch = magnet.match(/btih:([a-fA-F0-9]{40})/i);
    const infoHash = hashMatch ? hashMatch[1].toLowerCase() : "";

    results.push({
      title: item.title,
      magnetUri: magnet,
      infoHash,
      seeds: item.seeds,
      leeches: item.leeches,
      size: item.size,
      sizeBytes: parseSize(item.size),
      quality,
      source: "1337x",
      codec: parseCodec(item.title),
      score: (item.seeds * 2) + (qualityWeight(quality) * 100),
    });
  }
  return results;
}

export const leetxScraper: TorrentScraper = {
  name: "1337x",
  enabled: true,

  async searchMovie(query, _opts): Promise<TorrentResult[]> {
    try {
      // Search just the title — 1337x treats multi-word queries as OR,
      // so adding year/extras pollutes results with unrelated matches.
      // Post-filtering in torrent.service.ts handles precision.
      const encoded = encodeURIComponent(query);
      let searchResults: SearchResult[] = [];

      // Try movie category first
      try {
        const { html } = await fetchWithMirrors(`/category-search/${encoded}/Movies/1/`);
        searchResults = parseSearchResults(html);
      } catch {
        const { html } = await fetchWithMirrors(`/search/${encoded}/1/`);
        searchResults = parseSearchResults(html);
      }

      const batch = searchResults.slice(0, 10);
      const magnets = await Promise.allSettled(
        batch.map((r) => getMagnetLink(r.detailPath)),
      );

      return toTorrentResults(batch, magnets);
    } catch {
      return [];
    }
  },

  async searchTv(query, _opts): Promise<TorrentResult[]> {
    try {
      // Search just the show title — adding S##E## causes 1337x to match
      // ANY show with that episode pattern (e.g. "S01E01" matches everything).
      // Season/episode filtering is handled by torrent.service.ts post-filter.
      const encoded = encodeURIComponent(query);

      let searchResults: SearchResult[] = [];
      try {
        const { html } = await fetchWithMirrors(`/category-search/${encoded}/TV/1/`);
        searchResults = parseSearchResults(html);
      } catch {
        const { html } = await fetchWithMirrors(`/search/${encoded}/1/`);
        searchResults = parseSearchResults(html);
      }

      const batch = searchResults.slice(0, 10);
      const magnets = await Promise.allSettled(
        batch.map((r) => getMagnetLink(r.detailPath)),
      );

      return toTorrentResults(batch, magnets);
    } catch {
      return [];
    }
  },
};
