import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { hostname, userInfo } from "os";
import { createHash, randomUUID } from "crypto";
import { JAMNS_DIR } from "../config.js";

let prisma: any = null;

function getPrisma() {
  if (!prisma) {
    // Lazy import to avoid crash when Prisma client hasn't been generated yet
    const { PrismaClient } = require("@prisma/client");
    prisma = new PrismaClient();
  }
  return prisma;
}

function getMachineId(): string {
  const deviceFile = join(JAMNS_DIR, "device.json");

  if (!existsSync(JAMNS_DIR)) {
    mkdirSync(JAMNS_DIR, { recursive: true });
  }

  let deviceSecret: string;
  if (existsSync(deviceFile)) {
    const data = JSON.parse(readFileSync(deviceFile, "utf-8"));
    deviceSecret = data.secret;
  } else {
    deviceSecret = randomUUID();
    writeFileSync(deviceFile, JSON.stringify({ secret: deviceSecret }));
  }

  const raw = `${hostname()}:${userInfo().username}:${deviceSecret}`;
  return createHash("sha256").update(raw).digest("hex");
}

let _currentUser: { id: string; machineId: string } | null = null;

export const db = {
  isAvailable(): boolean {
    try {
      getPrisma();
      return true;
    } catch {
      return false;
    }
  },

  async getOrCreateUser() {
    if (_currentUser) return _currentUser;

    const machineId = getMachineId();
    const user = await getPrisma().user.upsert({
      where: { machineId },
      update: {},
      create: { machineId },
    });

    _currentUser = user;
    return user;
  },

  async getPreferences() {
    const user = await this.getOrCreateUser();
    let prefs = await getPrisma().userPreferences.findUnique({
      where: { userId: user.id },
    });

    if (!prefs) {
      prefs = await getPrisma().userPreferences.create({
        data: { userId: user.id },
      });
    }

    return prefs;
  },

  async updatePreferences(data: {
    preferredQuality?: "UHD_4K" | "HD_1080P" | "HD_720P" | "SD_480P";
    preferredLang?: string;
    subtitleLang?: string;
    region?: string;
    autoOpenBrowser?: boolean;
    adultContent?: boolean;
  }) {
    const user = await this.getOrCreateUser();
    return getPrisma().userPreferences.upsert({
      where: { userId: user.id },
      update: data,
      create: { userId: user.id, ...data },
    });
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
    const user = await this.getOrCreateUser();
    return getPrisma().watchHistory.create({
      data: {
        userId: user.id,
        tmdbId: entry.tmdbId,
        mediaType: entry.mediaType,
        title: entry.title,
        posterPath: entry.posterPath,
        year: entry.year,
        seasonNum: entry.seasonNum,
        episodeNum: entry.episodeNum,
        episodeTitle: entry.episodeTitle,
        source: entry.source,
        quality: entry.quality,
        torrentName: entry.torrentName,
      },
    });
  },

  async getWatchHistory(opts?: { limit?: number; offset?: number }) {
    const user = await this.getOrCreateUser();
    return getPrisma().watchHistory.findMany({
      where: { userId: user.id },
      orderBy: { watchedAt: "desc" },
      take: opts?.limit ?? 50,
      skip: opts?.offset ?? 0,
    });
  },

  async rateWatchEntry(entryId: string, rating: number) {
    return getPrisma().watchHistory.update({
      where: { id: entryId },
      data: { rating: Math.min(5, Math.max(1, rating)) },
    });
  },

  async hasWatched(tmdbId: number) {
    const user = await this.getOrCreateUser();
    const count = await getPrisma().watchHistory.count({
      where: { userId: user.id, tmdbId },
    });
    return count > 0;
  },

  async addToWatchlist(item: {
    tmdbId: number;
    mediaType: "MOVIE" | "TV";
    title: string;
    posterPath?: string;
    year?: number;
    overview?: string;
  }) {
    const user = await this.getOrCreateUser();
    return getPrisma().watchlistItem.upsert({
      where: {
        userId_tmdbId_mediaType: {
          userId: user.id,
          tmdbId: item.tmdbId,
          mediaType: item.mediaType,
        },
      },
      update: {},
      create: {
        userId: user.id,
        tmdbId: item.tmdbId,
        mediaType: item.mediaType,
        title: item.title,
        posterPath: item.posterPath,
        year: item.year,
        overview: item.overview,
      },
    });
  },

  async removeFromWatchlist(tmdbId: number, mediaType: "MOVIE" | "TV") {
    const user = await this.getOrCreateUser();
    await getPrisma().watchlistItem.deleteMany({
      where: { userId: user.id, tmdbId, mediaType },
    });
  },

  async getWatchlist() {
    const user = await this.getOrCreateUser();
    return getPrisma().watchlistItem.findMany({
      where: { userId: user.id },
      orderBy: { addedAt: "desc" },
    });
  },

  async isInWatchlist(tmdbId: number) {
    const user = await this.getOrCreateUser();
    const count = await getPrisma().watchlistItem.count({
      where: { userId: user.id, tmdbId },
    });
    return count > 0;
  },

  async disconnect() {
    if (prisma) await prisma.$disconnect();
  },
};
