import type { QualityTier } from "../types/index.js";

const QUALITY_PATTERNS: [RegExp, QualityTier][] = [
  [/2160p|4k|uhd/i, "4K"],
  [/1080p|fullhd|full.hd/i, "1080p"],
  [/720p|hd(?!r)/i, "720p"],
  [/480p|sd|dvdrip|web.?dl(?!.*1080|.*720|.*2160)/i, "480p"],
];

export function parseQuality(title: string): QualityTier {
  for (const [pattern, quality] of QUALITY_PATTERNS) {
    if (pattern.test(title)) return quality;
  }
  return "unknown";
}

export function parseCodec(title: string): string | undefined {
  if (/x265|h\.?265|hevc/i.test(title)) return "x265";
  if (/x264|h\.?264|avc/i.test(title)) return "x264";
  if (/av1/i.test(title)) return "AV1";
  if (/xvid/i.test(title)) return "XviD";
  return undefined;
}

export function qualityWeight(q: QualityTier): number {
  switch (q) {
    case "4K": return 4;
    case "1080p": return 3;
    case "720p": return 2;
    case "480p": return 1;
    case "unknown": return 0;
  }
}

export function parseSize(sizeStr: string): number {
  const match = sizeStr.match(/([\d.]+)\s*(GB|MB|KB|TB)/i);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  const unit = match[2].toUpperCase();
  switch (unit) {
    case "TB": return num * 1024 * 1024 * 1024 * 1024;
    case "GB": return num * 1024 * 1024 * 1024;
    case "MB": return num * 1024 * 1024;
    case "KB": return num * 1024;
    default: return 0;
  }
}

export function extractInfoHash(magnetUri: string): string {
  const match = magnetUri.match(/btih:([a-fA-F0-9]{40})/);
  if (match) return match[1].toLowerCase();
  // Base32 encoded hash
  const b32 = magnetUri.match(/btih:([A-Z2-7]{32})/i);
  if (b32) return b32[1].toLowerCase();
  return magnetUri;
}

// --- Torrent title matching utilities ---

const NOISE_WORDS = new Set([
  "the", "a", "an", "and", "of", "in", "to", "for", "is", "on", "at", "by", "or",
]);

export function normalizeTorrentTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[._\-]/g, " ")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function titleWordOverlap(searchTitle: string, torrentTitle: string): number {
  const normSearch = normalizeTorrentTitle(searchTitle);
  const normTorrent = normalizeTorrentTitle(torrentTitle);
  const searchWords = normSearch.split(" ").filter(w => w.length >= 2 && !NOISE_WORDS.has(w));
  if (searchWords.length === 0) return 1;
  const matched = searchWords.filter(w => normTorrent.includes(w));
  return matched.length / searchWords.length;
}

export function hasTvEpisodePattern(torrentTitle: string, season?: number, episode?: number): boolean {
  const norm = torrentTitle.toLowerCase();
  if (season !== undefined && episode !== undefined) {
    const s = String(season).padStart(2, "0");
    const e = String(episode).padStart(2, "0");
    // Exact episode match
    if (
      norm.includes(`s${s}e${e}`) ||
      norm.includes(`s${season}e${episode}`) ||
      norm.includes(`${season}x${e}`)
    ) return true;
    // Season packs contain all episodes — accept them too
    if (isSeasonPack(norm, season)) return true;
    return false;
  }
  if (season !== undefined) {
    const s = String(season).padStart(2, "0");
    return norm.includes(`s${s}`) || norm.includes(`season ${season}`) || norm.includes(`season.${season}`);
  }
  return true;
}

function isSeasonPack(norm: string, season: number): boolean {
  const s = String(season).padStart(2, "0");
  // "S01 Complete", "S01.Complete", "Season 1 Complete", "S01" without any E##
  const hasSeasonTag = norm.includes(`s${s}`) || norm.includes(`season ${season}`) || norm.includes(`season.${season}`);
  if (!hasSeasonTag) return false;
  // Must NOT have a specific episode — it's a pack
  const hasEpisode = /s\d{1,2}e\d{1,2}|\d{1,2}x\d{2}/i.test(norm);
  if (hasEpisode) return false;
  // Extra signals: "complete", "full", or just "S01" alone (common for packs)
  return true;
}
