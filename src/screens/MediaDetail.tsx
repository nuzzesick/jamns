import React, { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import { Spinner, ProviderList } from "../components/index.js";
import { tmdb } from "../services/index.js";
import { formatRating, formatRuntime, truncate } from "../utils/format.js";
import type { Navigation } from "../hooks/useNavigation.js";
import type {
  MovieDetails,
  TvShowDetails,
  WatchProviders,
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message ?? "Failed to load details");
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [tmdbId, mediaType]);

  useInput((input, key) => {
    if (key.escape || input === "b") {
      nav.pop();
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

      {/* Torrent section placeholder */}
      <Box
        flexDirection="column"
        marginTop={1}
        borderStyle="single"
        borderColor="gray"
        paddingX={1}
        paddingY={0}
      >
        <Text bold dimColor>
          Torrent Options
        </Text>
        <Text dimColor>Coming in Phase 2...</Text>
      </Box>

      {/* Controls */}
      <Box marginTop={1}>
        <Text dimColor>
          Esc to go back
        </Text>
      </Box>
    </Box>
  );
}
