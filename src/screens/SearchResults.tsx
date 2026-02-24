import React from "react";
import { Box, Text } from "ink";
import { MediaList } from "../components/index.js";
import type { Navigation } from "../hooks/useNavigation.js";
import type { MediaResult } from "../types/index.js";

interface SearchResultsProps {
  nav: Navigation;
  query: string;
  results: MediaResult[];
}

export function SearchResults({ nav, query, results }: SearchResultsProps) {
  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="cyan">
          Results for "{query}"
        </Text>
        <Text dimColor> ({results.length} found)</Text>
      </Box>

      <MediaList
        items={results}
        onSelect={(item) =>
          nav.push("mediaDetail", {
            tmdbId: item.tmdbId,
            mediaType: item.mediaType,
          })
        }
        onBack={() => nav.pop()}
      />
    </Box>
  );
}
