import React from "react";
import { Box, Text } from "ink";
import type { MediaResult } from "../types/index.js";
import { formatRating, truncate } from "../utils/format.js";

interface MediaCardProps {
  media: MediaResult;
  isSelected?: boolean;
  index?: number;
  compact?: boolean;
}

export function MediaCard({
  media,
  isSelected = false,
  index,
  compact = false,
}: MediaCardProps) {
  const typeLabel = media.mediaType === "movie" ? "MOVIE" : "TV";
  const yearStr = media.year ?? "N/A";
  const rating = formatRating(media.voteAverage);

  if (compact) {
    return (
      <Box>
        <Text color={isSelected ? "cyan" : undefined} bold={isSelected}>
          {isSelected ? ">" : " "}{" "}
          {index !== undefined ? `${index + 1}. ` : ""}
          {truncate(media.title, 40)} ({yearStr}) {rating}/10
        </Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" paddingLeft={isSelected ? 0 : 2}>
      <Box>
        <Text
          color={isSelected ? "cyan" : "white"}
          bold={isSelected}
        >
          {isSelected ? "> " : "  "}
          {index !== undefined ? `${index + 1}. ` : ""}
          {media.title}
        </Text>
        <Text dimColor> ({yearStr})</Text>
        <Text color="yellow"> {rating}/10</Text>
        <Text color={media.mediaType === "movie" ? "blue" : "magenta"}>
          {" "}
          [{typeLabel}]
        </Text>
      </Box>
      {media.overview && (
        <Text dimColor wrap="truncate-end">
          {"    "}
          {truncate(media.overview, 80)}
        </Text>
      )}
    </Box>
  );
}
