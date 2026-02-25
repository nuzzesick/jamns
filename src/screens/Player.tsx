import React, { useEffect, useRef, useState } from "react";
import { Box, Text, useInput } from "ink";
import { useStream } from "../hooks/useStream.js";
import { streamService } from "../services/stream.service.js";
import { subtitleService } from "../services/subtitle.service.js";
import { tmdb } from "../services/tmdb.service.js";
import { db } from "../services/db.service.js";
import { formatSpeed, formatFileSize, formatRuntime } from "../utils/format.js";
import type { Navigation } from "../hooks/useNavigation.js";
import type { MovieDetails, TvShowDetails } from "../types/index.js";

interface PlayerProps {
  nav: Navigation;
  magnetUri: string;
  mediaTitle: string;
  quality: string;
  imdbId?: string;
  tmdbId?: number;
  mediaType?: "movie" | "tv";
  season?: number;
  episode?: number;
  subtitleLang?: string;
  subtitleLangLabel?: string;
}

function ProgressBar({ progress, width = 30 }: { progress: number; width?: number }) {
  const filled = Math.round(progress * width);
  const empty = width - filled;
  const bar = "\u2588".repeat(filled) + "\u2591".repeat(empty);
  const pct = (progress * 100).toFixed(1);
  return (
    <Text>
      [{bar}] {pct}%
    </Text>
  );
}

export function Player({ nav, magnetUri, mediaTitle, quality, imdbId, tmdbId, mediaType, season, episode, subtitleLang, subtitleLangLabel }: PlayerProps) {
  const { status, error, stop } = useStream(magnetUri);
  const [subtitleStatus, setSubtitleStatus] = useState<"searching" | "loaded" | "none" | "error">(
    subtitleLang ? "searching" : "none"
  );
  const [subtitleError, setSubtitleError] = useState<string | null>(null);
  const subtitleSearched = useRef(false);
  const historyTracked = useRef(false);
  const metadataSent = useRef(false);

  // Fetch TMDB metadata and send to worker for the browser player
  useEffect(() => {
    if (metadataSent.current || !tmdbId || !mediaType) return;
    metadataSent.current = true;

    (async () => {
      try {
        const details = mediaType === "movie"
          ? await tmdb.getMovieDetails(tmdbId)
          : await tmdb.getTvShowDetails(tmdbId);

        const directors = details.credits.crew.filter(c => c.job === "Director");
        const topCast = details.credits.cast.slice(0, 8);

        const metadata = {
          title: details.title,
          year: details.year,
          rating: details.voteAverage,
          overview: details.overview,
          genres: details.genres.map(g => g.name).join(", "),
          cast: topCast.map(c => c.name).join(", "),
          director: directors.map(d => d.name).join(", "),
          runtime: mediaType === "movie"
            ? formatRuntime((details as MovieDetails).runtime)
            : `${(details as TvShowDetails).numberOfSeasons} season${(details as TvShowDetails).numberOfSeasons !== 1 ? "s" : ""}`,
          posterUrl: tmdb.getImageUrl(details.posterPath, "w500"),
          backdropUrl: tmdb.getImageUrl(details.backdropPath, "w1280"),
        };

        streamService.sendMetadata(metadata);
      } catch {}
    })();
  }, []);

  // Search and download subtitles in parallel with streaming
  useEffect(() => {
    if (subtitleSearched.current) return;
    subtitleSearched.current = true;

    if (!subtitleLang || !subtitleService.isAvailable()) {
      setSubtitleStatus("none");
      return;
    }

    (async () => {
      try {
        const path = await subtitleService.searchAndDownload({
          imdbId,
          tmdbId,
          query: mediaTitle,
          language: subtitleLang,
          season,
          episode,
        });
        if (path) {
          streamService.sendSubtitle(path, subtitleLangLabel);
          setSubtitleStatus("loaded");
        } else {
          setSubtitleError(subtitleService.getLastError());
          setSubtitleStatus("none");
        }
      } catch {
        setSubtitleStatus("error");
      }
    })();
  }, []);

  // Track watch history when stream becomes ready
  useEffect(() => {
    if (status?.ready && !historyTracked.current && tmdbId) {
      historyTracked.current = true;
      db.addWatchHistory({
        tmdbId,
        mediaType: mediaType === "tv" ? "TV" : "MOVIE",
        title: mediaTitle,
        seasonNum: season,
        episodeNum: episode,
        source: "TORRENT",
        quality,
        torrentName: status.name || mediaTitle,
      }).catch(() => {}); // non-fatal
    }
  }, [status?.ready]);

  useInput(async (input, key) => {
    if (input === "q" || key.escape) {
      await stop();
      nav.pop();
    }
    if (input === "c" && status?.ready && !status?.castDevice) {
      nav.push("castSelect");
    }
    if (input === "s" && status?.castDevice) {
      streamService.stopCast();
    }
  });

  if (error) {
    return (
      <Box flexDirection="column" paddingLeft={2}>
        <Text bold color="red">
          Stream Error
        </Text>
        <Text color="red">{error}</Text>
        <Box marginTop={1}>
          <Text dimColor>Press q or Esc to go back</Text>
        </Box>
      </Box>
    );
  }

  const stateLabel = status?.state === "connecting"
    ? "Connecting to peers..."
    : status?.state === "buffering"
      ? "Buffering..."
      : status?.state === "streaming"
        ? "Streaming"
        : "Starting...";

  const stateColor = status?.state === "streaming"
    ? "green"
    : status?.state === "error"
      ? "red"
      : "yellow";

  return (
    <Box flexDirection="column" paddingLeft={2}>
      {/* Header */}
      <Box marginBottom={1}>
        <Text bold color="cyan">
          Now Playing: {mediaTitle}
        </Text>
        <Text dimColor> [{quality}]</Text>
      </Box>

      {/* Status */}
      <Box>
        <Text color={stateColor} bold>
          {status?.ready ? "\u25B6" : "\u25CF"} {stateLabel}
        </Text>
      </Box>

      {/* Progress */}
      {status && (
        <Box flexDirection="column" marginTop={1}>
          <ProgressBar progress={status.progress} />

          <Box gap={3} marginTop={1}>
            <Box>
              <Text bold>Peers: </Text>
              <Text color="cyan">{status.peers}</Text>
            </Box>
            <Box>
              <Text bold>DL: </Text>
              <Text color="green">{formatSpeed(status.downloadSpeed)}</Text>
            </Box>
            <Box>
              <Text bold>UL: </Text>
              <Text color="yellow">{formatSpeed(status.uploadSpeed)}</Text>
            </Box>
          </Box>

          <Box gap={3}>
            <Box>
              <Text bold>Downloaded: </Text>
              <Text>
                {formatFileSize(status.downloaded)} / {formatFileSize(status.total)}
              </Text>
            </Box>
            {status.timeRemaining < Infinity && status.timeRemaining > 0 && (
              <Box>
                <Text bold>ETA: </Text>
                <Text>{Math.ceil(status.timeRemaining / 1000)}s</Text>
              </Box>
            )}
          </Box>
        </Box>
      )}

      {/* Stream URL */}
      {status?.streamUrl && (
        <Box marginTop={1}>
          <Text dimColor>Player: </Text>
          <Text color="blue">{status.streamUrl}</Text>
        </Box>
      )}

      {/* LAN URL for TV browser */}
      {status?.lanPlayerUrl && (
        <Box>
          <Text dimColor>TV URL: </Text>
          <Text color="magenta">{status.lanPlayerUrl}</Text>
        </Box>
      )}

      {status?.ready && !status?.castDevice && (
        <Box marginTop={1}>
          <Text color="green" bold>
            Browser player opened! Open TV URL on your TV's browser to watch there.
          </Text>
        </Box>
      )}

      {/* Cast status */}
      {status?.castDevice && (
        <Box marginTop={1}>
          <Text color="magenta" bold>
            Casting to: {status.castDevice}
          </Text>
        </Box>
      )}

      {/* Subtitle status */}
      <Box marginTop={0}>
        <Text dimColor>
          Subtitles: {subtitleStatus === "searching"
            ? `searching (${subtitleLangLabel || subtitleLang})...`
            : subtitleStatus === "loaded"
              ? `loaded [${subtitleLangLabel || subtitleLang}]`
              : subtitleStatus === "error"
                ? "error fetching"
                : subtitleLang
                  ? (subtitleError || "not found")
                  : "disabled"}
        </Text>
      </Box>

      {/* Controls */}
      <Box marginTop={1}>
        <Text dimColor>
          q/Esc to stop
          {status?.ready && !status?.castDevice ? " | c to cast (DLNA)" : ""}
          {status?.castDevice ? " | s to stop casting" : ""}
        </Text>
      </Box>
    </Box>
  );
}
