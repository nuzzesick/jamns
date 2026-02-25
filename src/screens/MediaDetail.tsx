import React, { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import { Spinner } from "../components/index.js";
import { TorrentList } from "../components/TorrentList.js";
import { tmdb, db } from "../services/index.js";
import { torrentService } from "../services/torrent.service.js";
import { formatRating, formatRuntime, truncate } from "../utils/format.js";
import type { Navigation } from "../hooks/useNavigation.js";
import type {
  MovieDetails,
  TvShowDetails,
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
  const [torrents, setTorrents] = useState<TorrentResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [torrentLoading, setTorrentLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [imdbId, setImdbId] = useState<string | undefined>(undefined);
  const [inWatchlist, setInWatchlist] = useState(false);

  // Load details
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const det = mediaType === "movie"
          ? await tmdb.getMovieDetails(tmdbId)
          : await tmdb.getTvShowDetails(tmdbId);
        if (!cancelled) {
          setDetails(det);
          setLoading(false);
          db.isInWatchlist(tmdbId).then((v) => { if (!cancelled) setInWatchlist(v); }).catch(() => {});

          if (mediaType === "tv") {
            // For TV shows: fetch IMDB ID then auto-navigate to seasons
            setTorrentLoading(false);
            const tv = det as TvShowDetails;
            let fetchedImdbId: string | undefined;
            try {
              const ext = await tmdb.getExternalIds(tmdbId, "tv");
              if (ext.imdbId) fetchedImdbId = ext.imdbId;
            } catch {}
            if (!cancelled) {
              if (fetchedImdbId) setImdbId(fetchedImdbId);
              nav.push("seasonSelect", {
                tmdbId,
                showTitle: det.title,
                seasons: tv.seasons,
                imdbId: fetchedImdbId,
              });
            }
          } else {
            const movie = det as MovieDetails;
            if (movie.imdbId) setImdbId(movie.imdbId);
            // Only search torrents for movies
            searchTorrents(det);
          }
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
      const movie = det as MovieDetails;
      const results = await torrentService.searchMovie(det.title, {
        year: det.year ?? undefined,
        imdbId: movie.imdbId ?? undefined,
      });
      setTorrents(results);
    } catch {
      // Torrent search failure is non-fatal
    } finally {
      setTorrentLoading(false);
    }
  };

  // When movie TorrentList is active, it handles its own Escape/b via onBack
  const torrentListActive = mediaType === "movie" && !torrentLoading && torrents.length > 0;

  useInput((input, key) => {
    if ((key.escape || input === "b") && !torrentListActive) {
      nav.pop();
    }
    if (input === "w" && details) {
      if (inWatchlist) {
        db.removeFromWatchlist(tmdbId, mediaType.toUpperCase() as "MOVIE" | "TV")
          .then(() => setInWatchlist(false))
          .catch(() => {});
      } else {
        db.addToWatchlist({
          tmdbId,
          mediaType: mediaType.toUpperCase() as "MOVIE" | "TV",
          title: details.title,
          posterPath: details.posterPath,
          year: details.year ?? undefined,
          overview: details.overview,
        })
          .then(() => setInWatchlist(true))
          .catch(() => {});
      }
    }
    // TV shows: Enter to browse seasons (if user came back from seasonSelect)
    if (key.return && details && mediaType === "tv") {
      const tv = details as TvShowDetails;
      nav.push("seasonSelect", {
        tmdbId,
        showTitle: details.title,
        seasons: tv.seasons,
        imdbId,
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
        {inWatchlist && <Text color="green"> [IN WATCHLIST]</Text>}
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

      {/* Torrent Options — only for movies */}
      {isMovie && (
        <Box
          flexDirection="column"
          marginTop={1}
          borderStyle="single"
          borderColor={torrents.length > 0 ? "yellow" : "gray"}
          paddingX={1}
          paddingY={0}
        >
          <Text bold color={torrents.length > 0 ? "yellow" : undefined} dimColor={torrents.length === 0}>
            Torrents{qualitySummary() ? ` — ${qualitySummary()}` : ""}
          </Text>
          {torrentLoading ? (
            <Spinner label="Searching torrents..." />
          ) : torrents.length === 0 ? (
            <Text dimColor>No torrents found.</Text>
          ) : (
            <TorrentList
              torrents={torrents}
              onSelect={(torrent) => {
                nav.push("subtitleLangSelect", {
                  magnetUri: torrent.magnetUri,
                  mediaTitle: details.title,
                  quality: torrent.quality,
                  imdbId,
                  tmdbId,
                  mediaType,
                });
              }}
              onBack={() => nav.pop()}
              maxVisible={5}
            />
          )}
        </Box>
      )}

      {/* TV: seasons prompt (shown if user navigates back from seasonSelect) */}
      {!isMovie && tvShow && (
        <Box marginTop={1}>
          <Text color="cyan">
            {tvShow.numberOfSeasons} season{tvShow.numberOfSeasons !== 1 ? "s" : ""} available — press Enter to browse
          </Text>
        </Box>
      )}

      {/* Controls */}
      <Box marginTop={1}>
        <Text dimColor>
          Esc to go back | w {inWatchlist ? "remove from" : "add to"} watchlist
          {!isMovie ? " | Enter to browse seasons" : ""}
          {isMovie && torrents.length > 0 ? " | j/k navigate, Enter to stream" : ""}
        </Text>
      </Box>
    </Box>
  );
}
