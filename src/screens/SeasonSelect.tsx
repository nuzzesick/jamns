import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import type { Navigation } from "../hooks/useNavigation.js";
import type { Season } from "../types/index.js";

interface SeasonSelectProps {
  nav: Navigation;
  tmdbId: number;
  showTitle: string;
  seasons: Season[];
  imdbId?: string;
}

export function SeasonSelect({ nav, tmdbId, showTitle, seasons, imdbId }: SeasonSelectProps) {
  // Filter out season 0 (specials) unless it's the only season
  const displaySeasons = seasons.length > 1
    ? seasons.filter((s) => s.seasonNumber > 0)
    : seasons;

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const maxVisible = 10;

  useInput((input, key) => {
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
        const next = Math.min(displaySeasons.length - 1, i + 1);
        if (next >= scrollOffset + maxVisible)
          setScrollOffset(next - maxVisible + 1);
        return next;
      });
    }
    if (key.return && displaySeasons[selectedIndex]) {
      const season = displaySeasons[selectedIndex];
      nav.push("episodeSelect", {
        tmdbId,
        showTitle,
        seasonNumber: season.seasonNumber,
        seasonName: season.name,
        imdbId,
      });
    }
  });

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="cyan">{showTitle}</Text>
        <Text dimColor> - Select Season</Text>
      </Box>

      <Box flexDirection="column">
        {displaySeasons
          .slice(scrollOffset, scrollOffset + maxVisible)
          .map((season, i) => {
            const idx = scrollOffset + i;
            const isSelected = idx === selectedIndex;
            return (
              <Box key={season.id}>
                <Text color={isSelected ? "cyan" : undefined} bold={isSelected}>
                  {isSelected ? "> " : "  "}
                  {season.name}
                </Text>
                <Text dimColor>
                  {" "}({season.episodeCount} episode{season.episodeCount !== 1 ? "s" : ""})
                </Text>
                {season.airDate && (
                  <Text dimColor> - {season.airDate.slice(0, 4)}</Text>
                )}
              </Box>
            );
          })}
        {scrollOffset + maxVisible < displaySeasons.length && (
          <Text dimColor>  ... {displaySeasons.length - scrollOffset - maxVisible} more</Text>
        )}
      </Box>

      <Box marginTop={1}>
        <Text dimColor>j/k to navigate | Enter to select | Esc to go back</Text>
      </Box>
    </Box>
  );
}
