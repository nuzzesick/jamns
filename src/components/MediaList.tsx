import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import type { MediaResult } from "../types/index.js";
import { MediaCard } from "./MediaCard.js";

interface MediaListProps {
  items: MediaResult[];
  onSelect: (item: MediaResult) => void;
  onBack?: () => void;
  maxVisible?: number;
}

export function MediaList({
  items,
  onSelect,
  onBack,
  maxVisible = 8,
}: MediaListProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);

  useInput((input, key) => {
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
    if (key.return) {
      if (items[selectedIndex]) onSelect(items[selectedIndex]);
    }
    if ((key.escape || input === "b") && onBack) {
      onBack();
    }
  });

  if (items.length === 0) {
    return <Text dimColor>No results found.</Text>;
  }

  const visibleItems = items.slice(scrollOffset, scrollOffset + maxVisible);

  return (
    <Box flexDirection="column">
      {scrollOffset > 0 && <Text dimColor>  ... {scrollOffset} more above</Text>}
      {visibleItems.map((item, i) => (
        <MediaCard
          key={item.tmdbId}
          media={item}
          index={scrollOffset + i}
          isSelected={scrollOffset + i === selectedIndex}
        />
      ))}
      {scrollOffset + maxVisible < items.length && (
        <Text dimColor>
          {"  "}... {items.length - scrollOffset - maxVisible} more below
        </Text>
      )}
      <Box marginTop={1}>
        <Text dimColor>
          j/k or arrows to navigate | Enter to select
          {onBack ? " | Esc to go back" : ""}
        </Text>
      </Box>
    </Box>
  );
}
