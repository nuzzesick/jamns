export type QualityTier = "4K" | "1080p" | "720p" | "480p" | "unknown";

export interface TorrentResult {
  title: string;
  magnetUri: string;
  infoHash: string;
  seeds: number;
  leeches: number;
  size: string;
  sizeBytes: number;
  quality: QualityTier;
  source: string;
  uploadDate?: string;
  codec?: string;
  score: number;
}

export interface TorrentsByQuality {
  "4K": TorrentResult[];
  "1080p": TorrentResult[];
  "720p": TorrentResult[];
  "480p": TorrentResult[];
  unknown: TorrentResult[];
}

export interface TorrentScraper {
  name: string;
  enabled: boolean;
  searchMovie(
    query: string,
    opts?: { year?: number; imdbId?: string },
  ): Promise<TorrentResult[]>;
  searchTv(
    query: string,
    opts?: { season?: number; episode?: number; imdbId?: string },
  ): Promise<TorrentResult[]>;
}
