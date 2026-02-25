import React, { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import { Spinner } from "../components/index.js";
import { tmdb } from "../services/index.js";
import { torrentService } from "../services/torrent.service.js";
import { truncate } from "../utils/format.js";
import type { Navigation } from "../hooks/useNavigation.js";
import type { Episode, TorrentResult } from "../types/index.js";

interface EpisodeSelectProps {
  nav: Navigation;
  tmdbId: number;
  showTitle: string;
  seasonNumber: number;
  seasonName: string;
  imdbId?: string;
}

export function EpisodeSelect({
  nav, tmdbId, showTitle, seasonNumber, seasonName, imdbId,
}: EpisodeSelectProps) {
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [torrentLoading, setTorrentLoading] = useState(false);
  const maxVisible = 8;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const eps = await tmdb.getSeasonEpisodes(tmdbId, seasonNumber);
        if (!cancelled) {
          setEpisodes(eps);
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message ?? "Failed to load episodes");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [tmdbId, seasonNumber]);

  useInput((input, key) => {
    if (torrentLoading) return;

    if (key.escape || input === "b") {
      nav.pop();
    }
    if (key.upArrow || input === "k") {
      setSelectedIndex((i) => {
        const next = Math.max(0, i - 1);
        if (next < scrollOffset) setScrollOffset(next);
        return next;
      });
    }
    if (key.downArrow || input === "j") {
      setSelectedIndex((i) => {
        const next = Math.min(episodes.length - 1, i + 1);
        if (next >= scrollOffset + maxVisible)
          setScrollOffset(next - maxVisible + 1);
        return next;
      });
    }
    if (key.return && episodes[selectedIndex]) {
      const ep = episodes[selectedIndex];
      searchTorrentsForEpisode(ep);
    }
  });

  const searchTorrentsForEpisode = async (episode: Episode) => {
    setTorrentLoading(true);
    try {
      const results = await torrentService.searchTv(
        showTitle,
        { season: seasonNumber, episode: episode.episodeNumber, imdbId },
      );

      const epTitle = `${showTitle} S${String(seasonNumber).padStart(2, "0")}E${String(episode.episodeNumber).padStart(2, "0")}`;

      if (results.length > 0) {
        nav.push("qualitySelect", {
          torrents: results,
          mediaTitle: epTitle,
          imdbId,
          tmdbId,
          mediaType: "tv",
          season: seasonNumber,
          episode: episode.episodeNumber,
        });
      } else {
        // Try broader search without episode number
        const broader = await torrentService.searchTv(
          showTitle,
          { season: seasonNumber, imdbId },
        );
        nav.push("qualitySelect", {
          torrents: broader,
          mediaTitle: epTitle,
          imdbId,
          tmdbId,
          mediaType: "tv",
          season: seasonNumber,
          episode: episode.episodeNumber,
        });
      }
    } catch {
      // Navigate anyway with empty results
      const epNum = episodes[selectedIndex]?.episodeNumber ?? 0;
      nav.push("qualitySelect", {
        torrents: [],
        mediaTitle: `${showTitle} S${String(seasonNumber).padStart(2, "0")}E${String(epNum).padStart(2, "0")}`,
        imdbId,
        tmdbId,
        mediaType: "tv",
        season: seasonNumber,
        episode: epNum,
      });
    } finally {
      setTorrentLoading(false);
    }
  };

  if (loading) {
    return (
      <Box paddingLeft={2}>
        <Spinner label={`Loading ${seasonName}...`} />
      </Box>
    );
  }

  if (error) {
    return (
      <Box paddingLeft={2} flexDirection="column">
        <Text color="red">Error: {error}</Text>
        <Text dimColor>Press Esc to go back</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="cyan">{showTitle}</Text>
        <Text dimColor> - {seasonName}</Text>
      </Box>

      {torrentLoading ? (
        <Spinner label="Searching for torrents..." />
      ) : (
        <Box flexDirection="column">
          {episodes
            .slice(scrollOffset, scrollOffset + maxVisible)
            .map((ep, i) => {
              const idx = scrollOffset + i;
              const isSelected = idx === selectedIndex;
              const epNum = String(ep.episodeNumber).padStart(2, "0");
              return (
                <Box key={ep.id} flexDirection="column">
                  <Box>
                    <Text color={isSelected ? "cyan" : undefined} bold={isSelected}>
                      {isSelected ? "> " : "  "}
                      E{epNum} - {truncate(ep.name, 45)}
                    </Text>
                    {ep.voteAverage > 0 && (
                      <Text color="yellow"> {ep.voteAverage.toFixed(1)}/10</Text>
                    )}
                    {ep.runtime && (
                      <Text dimColor> ({ep.runtime}min)</Text>
                    )}
                  </Box>
                  {isSelected && ep.overview && (
                    <Box paddingLeft={4}>
                      <Text dimColor>{truncate(ep.overview, 80)}</Text>
                    </Box>
                  )}
                </Box>
              );
            })}
          {scrollOffset + maxVisible < episodes.length && (
            <Text dimColor>  ... {episodes.length - scrollOffset - maxVisible} more</Text>
          )}
        </Box>
      )}

      <Box marginTop={1}>
        <Text dimColor>j/k to navigate | Enter to find torrents | Esc to go back</Text>
      </Box>
    </Box>
  );
}
