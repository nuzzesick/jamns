import * as cheerio from "cheerio";
import type { TorrentResult, TorrentScraper } from "../types/index.js";
import {
  parseQuality,
  parseCodec,
  parseSize,
  qualityWeight,
} from "../utils/quality.js";

const BASE_URL = "https://1337x.to";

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

async function getSearchResults(query: string): Promise<{ title: string; detailUrl: string; seeds: number; leeches: number; size: string }[]> {
  const encoded = encodeURIComponent(query);
  const html = await fetchPage(`${BASE_URL}/search/${encoded}/1/`);
  const $ = cheerio.load(html);
  const results: { title: string; detailUrl: string; seeds: number; leeches: number; size: string }[] = [];

  $("table.table-list tbody tr").each((_i, row) => {
    const nameCell = $(row).find("td.name a:nth-child(2)");
    const title = nameCell.text().trim();
    const href = nameCell.attr("href");
    const seeds = parseInt($(row).find("td.seeds").text().trim()) || 0;
    const leeches = parseInt($(row).find("td.leeches").text().trim()) || 0;
    const sizeCell = $(row).find("td.size");
    // Remove the <span> inside size cell to get clean size text
    sizeCell.find("span").remove();
    const size = sizeCell.text().trim();

    if (title && href) {
      results.push({
        title,
        detailUrl: `${BASE_URL}${href}`,
        seeds,
        leeches,
        size,
      });
    }
  });

  return results.slice(0, 10); // Limit to top 10
}

async function getMagnetLink(detailUrl: string): Promise<string | null> {
  try {
    const html = await fetchPage(detailUrl);
    const $ = cheerio.load(html);
    const magnet = $("a[href^='magnet:']").first().attr("href");
    return magnet ?? null;
  } catch {
    return null;
  }
}

export const leetxScraper: TorrentScraper = {
  name: "1337x",
  enabled: true,

  async searchMovie(query, opts): Promise<TorrentResult[]> {
    try {
      const searchQuery = opts?.year ? `${query} ${opts.year}` : query;
      const searchResults = await getSearchResults(searchQuery);

      // Fetch magnet links in parallel (max 5 concurrent)
      const results: TorrentResult[] = [];
      const batch = searchResults.slice(0, 5);
      const magnets = await Promise.allSettled(
        batch.map((r) => getMagnetLink(r.detailUrl)),
      );

      for (let i = 0; i < batch.length; i++) {
        const item = batch[i];
        const magnetResult = magnets[i];
        if (magnetResult.status !== "fulfilled" || !magnetResult.value)
          continue;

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
    } catch {
      return [];
    }
  },

  async searchTv(query, opts): Promise<TorrentResult[]> {
    try {
      let searchQuery = query;
      if (opts?.season !== undefined && opts?.episode !== undefined) {
        const s = String(opts.season).padStart(2, "0");
        const e = String(opts.episode).padStart(2, "0");
        searchQuery = `${query} S${s}E${e}`;
      } else if (opts?.season !== undefined) {
        const s = String(opts.season).padStart(2, "0");
        searchQuery = `${query} S${s}`;
      }

      const searchResults = await getSearchResults(searchQuery);
      const results: TorrentResult[] = [];
      const batch = searchResults.slice(0, 5);
      const magnets = await Promise.allSettled(
        batch.map((r) => getMagnetLink(r.detailUrl)),
      );

      for (let i = 0; i < batch.length; i++) {
        const item = batch[i];
        const magnetResult = magnets[i];
        if (magnetResult.status !== "fulfilled" || !magnetResult.value)
          continue;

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
    } catch {
      return [];
    }
  },
};
