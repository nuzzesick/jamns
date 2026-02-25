import { getConfig } from "../config.js";
import type {
  MediaResult,
  MovieDetails,
  TvShowDetails,
  WatchProviders,
  Genre,
  Episode,
} from "../types/index.js";

const BASE_URL = "https://api.themoviedb.org/3";

// Simple TTL cache
const cache = new Map<string, { data: unknown; expiry: number }>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiry) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCache(key: string, data: unknown, ttlMs: number) {
  cache.set(key, { data, expiry: Date.now() + ttlMs });
}

async function tmdbFetch<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const cacheKey = `${path}?${JSON.stringify(params)}`;
  const cached = getCached<T>(cacheKey);
  if (cached) return cached;

  const url = new URL(`${BASE_URL}${path}`);
  url.searchParams.set("api_key", getConfig().tmdbApiKey);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const res = await fetch(url.toString(), {
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`TMDB API error: ${res.status} ${res.statusText}`);
  }

  const data = (await res.json()) as T;
  setCache(cacheKey, data, 15 * 60 * 1000); // 15 min default TTL
  return data;
}

function mapMediaResult(item: any, forceType?: "movie" | "tv"): MediaResult {
  const mediaType = forceType ?? item.media_type ?? "movie";
  const title = mediaType === "movie" ? item.title : item.name;
  const releaseDate =
    mediaType === "movie" ? item.release_date : item.first_air_date;

  return {
    id: item.id,
    tmdbId: item.id,
    title: title ?? "Unknown",
    mediaType,
    overview: item.overview ?? "",
    posterPath: item.poster_path,
    backdropPath: item.backdrop_path,
    releaseDate: releaseDate ?? "",
    year: releaseDate ? parseInt(releaseDate.slice(0, 4)) : null,
    voteAverage: item.vote_average ?? 0,
    voteCount: item.vote_count ?? 0,
    genreIds: item.genre_ids ?? [],
    popularity: item.popularity ?? 0,
  };
}

export const tmdb = {
  async searchMulti(query: string, page = 1): Promise<MediaResult[]> {
    const data = await tmdbFetch<{ results: any[] }>("/search/multi", {
      query,
      page: String(page),
      include_adult: "false",
    });
    return data.results
      .filter((r) => r.media_type === "movie" || r.media_type === "tv")
      .map((r) => mapMediaResult(r));
  },

  async searchMovies(query: string, page = 1): Promise<MediaResult[]> {
    const data = await tmdbFetch<{ results: any[] }>("/search/movie", {
      query,
      page: String(page),
    });
    return data.results.map((r) => mapMediaResult(r, "movie"));
  },

  async searchTvShows(query: string, page = 1): Promise<MediaResult[]> {
    const data = await tmdbFetch<{ results: any[] }>("/search/tv", {
      query,
      page: String(page),
    });
    return data.results.map((r) => mapMediaResult(r, "tv"));
  },

  async getTrending(
    mediaType: "movie" | "tv" | "all" = "all",
    timeWindow: "day" | "week" = "week",
  ): Promise<MediaResult[]> {
    const data = await tmdbFetch<{ results: any[] }>(
      `/trending/${mediaType}/${timeWindow}`,
    );
    return data.results.map((r) => mapMediaResult(r));
  },

  async getMovieDetails(tmdbId: number): Promise<MovieDetails> {
    const data = await tmdbFetch<any>(`/movie/${tmdbId}`, {
      append_to_response: "credits",
    });
    const base = mapMediaResult(data, "movie");
    return {
      ...base,
      mediaType: "movie" as const,
      runtime: data.runtime,
      imdbId: data.imdb_id,
      tagline: data.tagline ?? "",
      genres: data.genres ?? [],
      status: data.status ?? "",
      budget: data.budget ?? 0,
      revenue: data.revenue ?? 0,
      credits: {
        cast: (data.credits?.cast ?? []).slice(0, 10).map((c: any) => ({
          id: c.id,
          name: c.name,
          character: c.character,
          profilePath: c.profile_path,
          order: c.order,
        })),
        crew: (data.credits?.crew ?? [])
          .filter((c: any) => c.job === "Director" || c.job === "Writer")
          .map((c: any) => ({
            id: c.id,
            name: c.name,
            job: c.job,
            department: c.department,
          })),
      },
    };
  },

  async getTvShowDetails(tmdbId: number): Promise<TvShowDetails> {
    const data = await tmdbFetch<any>(`/tv/${tmdbId}`, {
      append_to_response: "credits",
    });
    const base = mapMediaResult(data, "tv");
    return {
      ...base,
      mediaType: "tv" as const,
      numberOfSeasons: data.number_of_seasons ?? 0,
      numberOfEpisodes: data.number_of_episodes ?? 0,
      episodeRunTime: data.episode_run_time ?? [],
      genres: data.genres ?? [],
      status: data.status ?? "",
      seasons: (data.seasons ?? []).map((s: any) => ({
        id: s.id,
        seasonNumber: s.season_number,
        name: s.name,
        overview: s.overview ?? "",
        episodeCount: s.episode_count,
        posterPath: s.poster_path,
        airDate: s.air_date,
      })),
      credits: {
        cast: (data.credits?.cast ?? []).slice(0, 10).map((c: any) => ({
          id: c.id,
          name: c.name,
          character: c.character,
          profilePath: c.profile_path,
          order: c.order,
        })),
        crew: (data.credits?.crew ?? [])
          .filter(
            (c: any) =>
              c.job === "Director" ||
              c.job === "Writer" ||
              c.job === "Executive Producer",
          )
          .map((c: any) => ({
            id: c.id,
            name: c.name,
            job: c.job,
            department: c.department,
          })),
      },
    };
  },

  async getSeasonEpisodes(
    tmdbId: number,
    seasonNum: number,
  ): Promise<Episode[]> {
    const data = await tmdbFetch<any>(`/tv/${tmdbId}/season/${seasonNum}`);
    return (data.episodes ?? []).map((e: any) => ({
      id: e.id,
      episodeNumber: e.episode_number,
      seasonNumber: e.season_number,
      name: e.name,
      overview: e.overview ?? "",
      airDate: e.air_date,
      runtime: e.runtime,
      voteAverage: e.vote_average ?? 0,
      stillPath: e.still_path,
    }));
  },

  async getWatchProviders(
    tmdbId: number,
    mediaType: "movie" | "tv",
    region?: string,
  ): Promise<WatchProviders> {
    const r = region ?? getConfig().defaultRegion;
    const data = await tmdbFetch<{ results: Record<string, any> }>(
      `/${mediaType}/${tmdbId}/watch/providers`,
    );
    const regionData = data.results[r] ?? {};

    const mapProvider = (p: any) => ({
      providerId: p.provider_id,
      providerName: p.provider_name,
      logoPath: p.logo_path,
      displayPriority: p.display_priority,
    });

    return {
      link: regionData.link ?? "",
      flatrate: (regionData.flatrate ?? []).map(mapProvider),
      rent: (regionData.rent ?? []).map(mapProvider),
      buy: (regionData.buy ?? []).map(mapProvider),
    };
  },

  async getRecommendations(
    tmdbId: number,
    mediaType: "movie" | "tv",
  ): Promise<MediaResult[]> {
    const data = await tmdbFetch<{ results: any[] }>(
      `/${mediaType}/${tmdbId}/recommendations`,
    );
    return data.results.map((r) => mapMediaResult(r, mediaType));
  },

  async getGenres(mediaType: "movie" | "tv"): Promise<Genre[]> {
    const data = await tmdbFetch<{ genres: any[] }>(
      `/genre/${mediaType}/list`,
    );
    return data.genres;
  },

  async getExternalIds(
    tmdbId: number,
    mediaType: "movie" | "tv",
  ): Promise<{ imdbId?: string }> {
    const data = await tmdbFetch<{ imdb_id?: string }>(
      `/${mediaType}/${tmdbId}/external_ids`,
    );
    return { imdbId: data.imdb_id ?? undefined };
  },

  getImageUrl(path: string | null, size = "w500"): string {
    if (!path) return "";
    return `https://image.tmdb.org/t/p/${size}${path}`;
  },
};
