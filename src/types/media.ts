export interface MediaResult {
  id: number;
  tmdbId: number;
  title: string;
  mediaType: "movie" | "tv";
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  year: number | null;
  voteAverage: number;
  voteCount: number;
  genreIds: number[];
  popularity: number;
}

export interface MovieDetails extends MediaResult {
  mediaType: "movie";
  runtime: number | null;
  imdbId: string | null;
  tagline: string;
  genres: Genre[];
  credits: Credits;
  status: string;
  budget: number;
  revenue: number;
}

export interface TvShowDetails extends MediaResult {
  mediaType: "tv";
  numberOfSeasons: number;
  numberOfEpisodes: number;
  episodeRunTime: number[];
  genres: Genre[];
  credits: Credits;
  status: string;
  seasons: Season[];
}

export interface Season {
  id: number;
  seasonNumber: number;
  name: string;
  overview: string;
  episodeCount: number;
  posterPath: string | null;
  airDate: string | null;
}

export interface Episode {
  id: number;
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  airDate: string | null;
  runtime: number | null;
  voteAverage: number;
  stillPath: string | null;
}

export interface Genre {
  id: number;
  name: string;
}

export interface Credits {
  cast: CastMember[];
  crew: CrewMember[];
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
  order: number;
}

export interface CrewMember {
  id: number;
  name: string;
  job: string;
  department: string;
}

export interface WatchProvider {
  providerId: number;
  providerName: string;
  logoPath: string;
  displayPriority: number;
}

export interface WatchProviders {
  link: string;
  flatrate: WatchProvider[];
  rent: WatchProvider[];
  buy: WatchProvider[];
}
