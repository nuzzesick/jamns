import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { randomUUID } from "crypto";
import { JAMNS_DIR } from "../config.js";

const DATA_DIR = join(JAMNS_DIR, "data");

function ensureDir() {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadJson<T>(filename: string, fallback: T): T {
  const path = join(DATA_DIR, filename);
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf-8"));
  } catch {
    return fallback;
  }
}

function saveJson(filename: string, data: unknown) {
  ensureDir();
  writeFileSync(join(DATA_DIR, filename), JSON.stringify(data, null, 2), "utf-8");
}

// --- Data types ---

interface Preferences {
  preferredQuality: string;
  preferredLang: string;
  subtitleLang: string;
  region: string;
  autoOpenBrowser: boolean;
  adultContent: boolean;
}

interface HistoryEntry {
  id: string;
  tmdbId: number;
  mediaType: "MOVIE" | "TV";
  title: string;
  posterPath?: string;
  year?: number;
  seasonNum?: number;
  episodeNum?: number;
  episodeTitle?: string;
  watchedAt: string;
  rating?: number;
  source: string;
  quality?: string;
  torrentName?: string;
}

interface WatchlistEntry {
  id: string;
  tmdbId: number;
  mediaType: "MOVIE" | "TV";
  title: string;
  posterPath?: string;
  year?: number;
  overview?: string;
  addedAt: string;
}

const DEFAULT_PREFS: Preferences = {
  preferredQuality: "HD_1080P",
  preferredLang: "en",
  subtitleLang: "en",
  region: "US",
  autoOpenBrowser: true,
  adultContent: false,
};

export const db = {
  isAvailable(): boolean {
    return true;
  },

  async getOrCreateUser() {
    return { id: "local", machineId: "local" };
  },

  async getPreferences() {
    return loadJson<Preferences>("preferences.json", { ...DEFAULT_PREFS });
  },

  async updatePreferences(data: {
    preferredQuality?: "UHD_4K" | "HD_1080P" | "HD_720P" | "SD_480P";
    preferredLang?: string;
    subtitleLang?: string;
    region?: string;
    autoOpenBrowser?: boolean;
    adultContent?: boolean;
  }) {
    const current = loadJson<Preferences>("preferences.json", { ...DEFAULT_PREFS });
    const updated = { ...current, ...data };
    saveJson("preferences.json", updated);
    return updated;
  },

  async addWatchHistory(entry: {
    tmdbId: number;
    mediaType: "MOVIE" | "TV";
    title: string;
    posterPath?: string;
    year?: number;
    seasonNum?: number;
    episodeNum?: number;
    episodeTitle?: string;
    source: string;
    quality?: string;
    torrentName?: string;
  }) {
    const history = loadJson<HistoryEntry[]>("history.json", []);
    const record: HistoryEntry = {
      id: randomUUID(),
      ...entry,
      watchedAt: new Date().toISOString(),
    };
    history.unshift(record);
    // Keep last 500 entries
    if (history.length > 500) history.length = 500;
    saveJson("history.json", history);
    return record;
  },

  async getWatchHistory(opts?: { limit?: number; offset?: number }) {
    const history = loadJson<HistoryEntry[]>("history.json", []);
    const offset = opts?.offset ?? 0;
    const limit = opts?.limit ?? 50;
    return history.slice(offset, offset + limit);
  },

  async rateWatchEntry(entryId: string, rating: number) {
    const history = loadJson<HistoryEntry[]>("history.json", []);
    const entry = history.find((e) => e.id === entryId);
    if (entry) {
      entry.rating = Math.min(5, Math.max(1, rating));
      saveJson("history.json", history);
    }
    return entry;
  },

  async hasWatched(tmdbId: number) {
    const history = loadJson<HistoryEntry[]>("history.json", []);
    return history.some((e) => e.tmdbId === tmdbId);
  },

  async addToWatchlist(item: {
    tmdbId: number;
    mediaType: "MOVIE" | "TV";
    title: string;
    posterPath?: string;
    year?: number;
    overview?: string;
  }) {
    const list = loadJson<WatchlistEntry[]>("watchlist.json", []);
    const exists = list.find(
      (e) => e.tmdbId === item.tmdbId && e.mediaType === item.mediaType,
    );
    if (exists) return exists;

    const record: WatchlistEntry = {
      id: randomUUID(),
      ...item,
      addedAt: new Date().toISOString(),
    };
    list.unshift(record);
    saveJson("watchlist.json", list);
    return record;
  },

  async removeFromWatchlist(tmdbId: number, mediaType: "MOVIE" | "TV") {
    const list = loadJson<WatchlistEntry[]>("watchlist.json", []);
    const filtered = list.filter(
      (e) => !(e.tmdbId === tmdbId && e.mediaType === mediaType),
    );
    saveJson("watchlist.json", filtered);
  },

  async getWatchlist() {
    return loadJson<WatchlistEntry[]>("watchlist.json", []);
  },

  async isInWatchlist(tmdbId: number) {
    const list = loadJson<WatchlistEntry[]>("watchlist.json", []);
    return list.some((e) => e.tmdbId === tmdbId);
  },

  async disconnect() {
    // No-op
  },
};
