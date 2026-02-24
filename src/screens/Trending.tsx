import React, { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import { MediaList, Spinner } from "../components/index.js";
import { tmdb } from "../services/index.js";
import type { Navigation } from "../hooks/useNavigation.js";
import type { MediaResult } from "../types/index.js";

interface TrendingProps {
  nav: Navigation;
}

type Tab = "all" | "movies" | "tv";

export function Trending({ nav }: TrendingProps) {
  const [tab, setTab] = useState<Tab>("all");
  const [items, setItems] = useState<MediaResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTrending = async (t: Tab) => {
    setLoading(true);
    setError(null);
    try {
      const mediaType = t === "movies" ? "movie" : t === "tv" ? "tv" : "all";
      const results = await tmdb.getTrending(mediaType, "week");
      setItems(results);
    } catch (err: any) {
      setError(err.message ?? "Failed to load trending");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrending(tab);
  }, [tab]);

  useInput((input, key) => {
    if (key.escape || input === "b") {
      nav.pop();
    }
    if (input === "1") setTab("all");
    if (input === "2") setTab("movies");
    if (input === "3") setTab("tv");
  });

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="cyan">
          Trending This Week
        </Text>
      </Box>

      {/* Tabs */}
      <Box gap={2} marginBottom={1}>
        {(["all", "movies", "tv"] as Tab[]).map((t, i) => (
          <Text
            key={t}
            bold={tab === t}
            color={tab === t ? "cyan" : undefined}
            dimColor={tab !== t}
          >
            [{i + 1}] {t.charAt(0).toUpperCase() + t.slice(1)}
          </Text>
        ))}
      </Box>

      {loading ? (
        <Spinner label="Loading trending..." />
      ) : error ? (
        <Text color="red">Error: {error}</Text>
      ) : (
        <MediaList
          items={items}
          onSelect={(item) =>
            nav.push("mediaDetail", {
              tmdbId: item.tmdbId,
              mediaType: item.mediaType,
            })
          }
          onBack={() => nav.pop()}
        />
      )}
    </Box>
  );
}
