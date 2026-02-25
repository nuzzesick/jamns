import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import { TextInput } from "@inkjs/ui";
import { Spinner } from "../components/index.js";
import { tmdb } from "../services/index.js";
import type { Navigation } from "../hooks/useNavigation.js";
import type { MediaResult } from "../types/index.js";

interface SearchProps {
  nav: Navigation;
}

export function Search({ nav }: SearchProps) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only listen for escape when TextInput isn't active (i.e. during loading)
  useInput((_input, key) => {
    if (key.escape) {
      nav.pop();
    }
  }, { isActive: loading });

  const handleSubmit = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;

    setQuery(trimmed);
    setLoading(true);
    setError(null);

    try {
      const results = await tmdb.searchMulti(trimmed);
      nav.replace("searchResults", { query: trimmed, results });
    } catch (err: any) {
      setError(err.message ?? "Search failed");
      setLoading(false);
    }
  };

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="cyan">
          Search Movies & TV Shows
        </Text>
      </Box>

      {loading ? (
        <Spinner label={`Searching for "${query}"...`} />
      ) : (
        <Box>
          <Text bold color="yellow">
            {"> "}
          </Text>
          <TextInput
            placeholder="Type a movie or show name..."
            onChange={setQuery}
            onSubmit={handleSubmit}
          />
        </Box>
      )}

      {error && (
        <Box marginTop={1}>
          <Text color="red">Error: {error}</Text>
        </Box>
      )}

      <Box marginTop={1}>
        <Text dimColor>Enter to search | Esc to go back</Text>
      </Box>
    </Box>
  );
}
