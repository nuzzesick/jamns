import React, { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import { Spinner } from "../components/index.js";
import { db } from "../services/index.js";
import { truncate } from "../utils/format.js";
import type { Navigation } from "../hooks/useNavigation.js";

interface WatchlistProps {
  nav: Navigation;
}

interface WatchlistEntry {
  id: string;
  tmdbId: number;
  mediaType: string;
  title: string;
  year: number | null;
  overview: string | null;
  addedAt: Date;
}

export function Watchlist({ nav }: WatchlistProps) {
  const [items, setItems] = useState<WatchlistEntry[]>([]);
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
        const list = await db.getWatchlist();
        setItems(list as any);
      } catch (err: any) {
        setError(err.message ?? "Failed to load watchlist");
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
        const next = Math.min(items.length - 1, i + 1);
        if (next >= scrollOffset + maxVisible)
          setScrollOffset(next - maxVisible + 1);
        return next;
      });
    }
    if (key.return && items[selectedIndex]) {
      const item = items[selectedIndex];
      nav.push("mediaDetail", {
        tmdbId: item.tmdbId,
        mediaType: item.mediaType.toLowerCase(),
      });
    }
    if (input === "d" && items[selectedIndex]) {
      // Delete from watchlist
      const item = items[selectedIndex];
      db.removeFromWatchlist(item.tmdbId, item.mediaType as any).then(() => {
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setSelectedIndex((i) => Math.min(i, items.length - 2));
      });
    }
  });

  if (loading) {
    return (
      <Box paddingLeft={2}>
        <Spinner label="Loading watchlist..." />
      </Box>
    );
  }

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="cyan">Watchlist</Text>
        <Text dimColor> ({items.length} items)</Text>
      </Box>

      {error ? (
        <Text color="red">{error}</Text>
      ) : items.length === 0 ? (
        <Text dimColor>Your watchlist is empty. Add titles from the detail view!</Text>
      ) : (
        <Box flexDirection="column">
          {items
            .slice(scrollOffset, scrollOffset + maxVisible)
            .map((item, i) => {
              const idx = scrollOffset + i;
              const isSelected = idx === selectedIndex;
              const typeLabel = item.mediaType === "MOVIE" ? "MOVIE" : "TV";
              return (
                <Box key={item.id} flexDirection="column">
                  <Box>
                    <Text color={isSelected ? "cyan" : undefined} bold={isSelected}>
                      {isSelected ? "> " : "  "}
                      {truncate(item.title, 45)}
                    </Text>
                    <Text dimColor> ({item.year ?? "N/A"})</Text>
                    <Text color={typeLabel === "MOVIE" ? "blue" : "magenta"}>
                      {" "}[{typeLabel}]
                    </Text>
                  </Box>
                  {item.overview && (
                    <Box paddingLeft={4}>
                      <Text dimColor>{truncate(item.overview, 70)}</Text>
                    </Box>
                  )}
                </Box>
              );
            })}
          {scrollOffset + maxVisible < items.length && (
            <Text dimColor>  ... {items.length - scrollOffset - maxVisible} more</Text>
          )}
        </Box>
      )}

      <Box marginTop={1}>
        <Text dimColor>
          j/k to navigate | Enter to view | d to remove | Esc to go back
        </Text>
      </Box>
    </Box>
  );
}
