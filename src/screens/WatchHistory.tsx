import React, { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import { Spinner } from "../components/index.js";
import { db } from "../services/index.js";
import { starString, truncate } from "../utils/format.js";
import type { Navigation } from "../hooks/useNavigation.js";

interface WatchHistoryProps {
  nav: Navigation;
}

interface HistoryEntry {
  id: string;
  tmdbId: number;
  mediaType: string;
  title: string;
  year: number | null;
  watchedAt: Date;
  rating: number | null;
  source: string;
  quality: string | null;
  completedPct: number | null;
}

export function WatchHistory({ nav }: WatchHistoryProps) {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const maxVisible = 8;

  useEffect(() => {
    (async () => {
      try {
        if (!db.isAvailable()) {
          setError("Database not configured. Set DATABASE_URL in ~/.jamns/.env");
          setLoading(false);
          return;
        }
        const history = await db.getWatchHistory({ limit: 50 });
        setEntries(history as any);
      } catch (err: any) {
        setError(err.message ?? "Failed to load history");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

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
        const next = Math.min(entries.length - 1, i + 1);
        if (next >= scrollOffset + maxVisible)
          setScrollOffset(next - maxVisible + 1);
        return next;
      });
    }
    if (key.return && entries[selectedIndex]) {
      const entry = entries[selectedIndex];
      nav.push("mediaDetail", {
        tmdbId: entry.tmdbId,
        mediaType: entry.mediaType.toLowerCase(),
      });
    }
  });

  if (loading) {
    return (
      <Box paddingLeft={2}>
        <Spinner label="Loading watch history..." />
      </Box>
    );
  }

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="cyan">Watch History</Text>
        <Text dimColor> ({entries.length} entries)</Text>
      </Box>

      {error ? (
        <Text color="red">{error}</Text>
      ) : entries.length === 0 ? (
        <Text dimColor>No watch history yet. Start watching something!</Text>
      ) : (
        <Box flexDirection="column">
          {entries
            .slice(scrollOffset, scrollOffset + maxVisible)
            .map((entry, i) => {
              const idx = scrollOffset + i;
              const isSelected = idx === selectedIndex;
              const date = new Date(entry.watchedAt).toLocaleDateString();
              return (
                <Box key={entry.id} flexDirection="column">
                  <Box>
                    <Text color={isSelected ? "cyan" : undefined} bold={isSelected}>
                      {isSelected ? "> " : "  "}
                      {truncate(entry.title, 40)}
                    </Text>
                    <Text dimColor> ({entry.year ?? "N/A"})</Text>
                    <Text color="yellow"> {entry.rating ? starString(entry.rating) : ""}</Text>
                  </Box>
                  <Box paddingLeft={4}>
                    <Text dimColor>
                      {date} | {entry.source}
                      {entry.quality ? ` | ${entry.quality}` : ""}
                    </Text>
                  </Box>
                </Box>
              );
            })}
          {scrollOffset + maxVisible < entries.length && (
            <Text dimColor>  ... {entries.length - scrollOffset - maxVisible} more</Text>
          )}
        </Box>
      )}

      <Box marginTop={1}>
        <Text dimColor>j/k to navigate | Enter to view | Esc to go back</Text>
      </Box>
    </Box>
  );
}
