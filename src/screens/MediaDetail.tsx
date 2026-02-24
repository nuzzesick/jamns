import React, { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import { Spinner, ProviderList } from "../components/index.js";
import { tmdb } from "../services/index.js";
import { torrentService } from "../services/torrent.service.js";
import { formatRating, formatRuntime, truncate } from "../utils/format.js";
import type { Navigation } from "../hooks/useNavigation.js";
import type {
  MovieDetails,
  TvShowDetails,
  WatchProviders,
  TorrentResult,
} from "../types/index.js";

interface MediaDetailProps {
  nav: Navigation;
  tmdbId: number;
  mediaType: "movie" | "tv";
}

type Details = MovieDetails | TvShowDetails;

export function MediaDetail({ nav, tmdbId, mediaType }: MediaDetailProps) {
  const [details, setDetails] = useState<Details | null>(null);
  const [providers, setProviders] = useState<WatchProviders | null>(null);
  const [torrents, setTorrents] = useState<TorrentResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [torrentLoading, setTorrentLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load details and providers
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [det, prov] = await Promise.all([
          mediaType === "movie"
            ? tmdb.getMovieDetails(tmdbId)
            : tmdb.getTvShowDetails(tmdbId),
          tmdb.getWatchProviders(tmdbId, mediaType),
        ]);
        if (!cancelled) {
          setDetails(det);
          setProviders(prov);
          setLoading(false);

          // Now search for torrents with the title info
          searchTorrents(det);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message ?? "Failed to load details");
          setLoading(false);
          setTorrentLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [tmdbId, mediaType]);

  const searchTorrents = async (det: Details) => {
    try {
      let results: TorrentResult[];
      if (mediaType === "movie") {
        const movie = det as MovieDetails;
        results = await torrentService.searchMovie(det.title, {
          year: det.year ?? undefined,
          imdbId: movie.imdbId ?? undefined,
        });
      } else {
        results = await torrentService.searchTv(det.title);
      }
      setTorrents(results);
    } catch {
      // Torrent search failure is non-fatal
    } finally {
      setTorrentLoading(false);
    }
  };

  useInput((input, key) => {
    if (key.escape || input === "b") {
      nav.pop();
    }
    if (input === "t" && torrents.length > 0 && details) {
      nav.push("qualitySelect", {
        torrents,
        mediaTitle: details.title,
      });
    }
  });

  if (loading) {
    return (
      <Box paddingLeft={2}>
        <Spinner label="Loading details..." />
      </Box>
    );
  }

  if (error || !details) {
    return (
      <Box paddingLeft={2} flexDirection="column">
        <Text color="red">Error: {error ?? "Unknown error"}</Text>
        <Text dimColor>Press Esc to go back</Text>
      </Box>
    );
  }

  const isMovie = mediaType === "movie";
  const movie = isMovie ? (details as MovieDetails) : null;
  const tvShow = !isMovie ? (details as TvShowDetails) : null;
  const directors = details.credits.crew.filter((c) => c.job === "Director");
  const topCast = details.credits.cast.slice(0, 5);

  // Summarize torrent quality tiers
  const qualitySummary = () => {
    if (torrentLoading) return null;
    if (torrents.length === 0) return null;
    const groups = torrentService.groupByQuality(torrents);
    const parts: string[] = [];
    if (groups["4K"].length > 0) parts.push(`4K (${groups["4K"].length})`);
    if (groups["1080p"].length > 0) parts.push(`1080p (${groups["1080p"].length})`);
    if (groups["720p"].length > 0) parts.push(`720p (${groups["720p"].length})`);
    if (groups["480p"].length > 0) parts.push(`480p (${groups["480p"].length})`);
    return parts.join(" | ");
  };

  return (
    <Box flexDirection="column" paddingLeft={2}>
      {/* Title */}
      <Box marginBottom={1}>
        <Text bold color="cyan">
          {details.title}
        </Text>
        <Text dimColor> ({details.year ?? "N/A"})</Text>
        <Text color="yellow"> {formatRating(details.voteAverage)}/10</Text>
        <Text color={isMovie ? "blue" : "magenta"}>
          {" "}[{isMovie ? "MOVIE" : "TV"}]
        </Text>
      </Box>

      {/* Metadata */}
      <Box gap={2} marginBottom={1}>
        {movie?.runtime && <Text>Runtime: {formatRuntime(movie.runtime)}</Text>}
        {tvShow && (
          <Text>
            {tvShow.numberOfSeasons} season{tvShow.numberOfSeasons !== 1 ? "s" : ""},{" "}
            {tvShow.numberOfEpisodes} episodes
          </Text>
        )}
        {details.genres.length > 0 && (
          <Text dimColor>
            {details.genres.map((g) => g.name).join(", ")}
          </Text>
        )}
      </Box>

      {/* Tagline */}
      {movie?.tagline && (
        <Text italic dimColor>
          "{movie.tagline}"
        </Text>
      )}

      {/* Overview */}
      <Box marginTop={1} marginBottom={1}>
        <Text>{truncate(details.overview, 300)}</Text>
      </Box>

      {/* Cast & Crew */}
      {directors.length > 0 && (
        <Box>
          <Text bold>Director: </Text>
          <Text>{directors.map((d) => d.name).join(", ")}</Text>
        </Box>
      )}
      {topCast.length > 0 && (
        <Box marginBottom={1}>
          <Text bold>Cast: </Text>
          <Text>
            {topCast.map((c) => `${c.name} (${c.character})`).join(", ")}
          </Text>
        </Box>
      )}

      {/* Watch Providers - LEGAL FIRST */}
      <Box
        flexDirection="column"
        marginTop={1}
        borderStyle="single"
        borderColor="green"
        paddingX={1}
        paddingY={0}
      >
        <Text bold color="green">
          Where to Watch (Legal)
        </Text>
        {providers && <ProviderList providers={providers} />}
      </Box>

      {/* Torrent Options */}
      <Box
        flexDirection="column"
        marginTop={1}
        borderStyle="single"
        borderColor={torrents.length > 0 ? "yellow" : "gray"}
        paddingX={1}
        paddingY={0}
      >
        <Text bold color={torrents.length > 0 ? "yellow" : undefined} dimColor={torrents.length === 0}>
          Torrent Options
        </Text>
        {torrentLoading ? (
          <Spinner label="Searching torrents..." />
        ) : torrents.length === 0 ? (
          <Text dimColor>No torrents found.</Text>
        ) : (
          <Box flexDirection="column">
            <Text>
              {torrents.length} torrent{torrents.length !== 1 ? "s" : ""} found
              {qualitySummary() ? ` - ${qualitySummary()}` : ""}
            </Text>
            {/* Show top 3 as preview */}
            {torrents.slice(0, 3).map((t, i) => (
              <Box key={t.infoHash || i} paddingLeft={1}>
                <Text dimColor>
                  {t.quality !== "unknown" ? `[${t.quality}]` : ""} {truncate(t.title, 50)} - {t.seeds} seeds - {t.size}
                </Text>
              </Box>
            ))}
            {torrents.length > 3 && (
              <Text dimColor>  ...and {torrents.length - 3} more</Text>
            )}
          </Box>
        )}
      </Box>

      {/* Controls */}
      <Box marginTop={1}>
        <Text dimColor>
          Esc to go back
          {torrents.length > 0 ? " | t to browse torrents" : ""}
        </Text>
      </Box>
    </Box>
  );
}
