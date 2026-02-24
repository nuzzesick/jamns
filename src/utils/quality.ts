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
