import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import type { TorrentResult } from "../types/index.js";
import { truncate } from "../utils/format.js";

interface TorrentListProps {
  torrents: TorrentResult[];
  onSelect: (torrent: TorrentResult) => void;
  onBack?: () => void;
  maxVisible?: number;
}

function QualityBadge({ quality }: { quality: string }) {
  const color =
    quality === "4K"
      ? "magenta"
      : quality === "1080p"
        ? "green"
        : quality === "720p"
          ? "yellow"
          : "gray";
  return (
    <Text color={color} bold>
      [{quality}]
    </Text>
  );
}

export function TorrentList({
  torrents,
  onSelect,
  onBack,
  maxVisible = 6,
}: TorrentListProps) {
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
        const next = Math.min(torrents.length - 1, i + 1);
        if (next >= scrollOffset + maxVisible)
          setScrollOffset(next - maxVisible + 1);
        return next;
      });
    }
    if (key.return) {
      if (torrents[selectedIndex]) onSelect(torrents[selectedIndex]);
    }
    if ((key.escape || input === "b") && onBack) {
      onBack();
    }
  });

  if (torrents.length === 0) {
    return <Text dimColor>No torrents found.</Text>;
  }

  const visible = torrents.slice(scrollOffset, scrollOffset + maxVisible);

  return (
    <Box flexDirection="column">
      {visible.map((t, i) => {
        const idx = scrollOffset + i;
        const isSelected = idx === selectedIndex;
        return (
          <Box key={t.infoHash || idx} flexDirection="column" paddingLeft={isSelected ? 0 : 2}>
            <Box>
              <Text color={isSelected ? "cyan" : undefined} bold={isSelected}>
                {isSelected ? "> " : "  "}
              </Text>
              <QualityBadge quality={t.quality} />
              <Text> </Text>
              <Text color={isSelected ? "cyan" : "white"}>
                {truncate(t.title, 55)}
              </Text>
            </Box>
            <Box paddingLeft={4}>
              <Text color="green">{t.seeds} seeds</Text>
              <Text dimColor> | {t.size}</Text>
              {t.codec && <Text dimColor> | {t.codec}</Text>}
              <Text dimColor> | {t.source}</Text>
            </Box>
          </Box>
        );
      })}
      {scrollOffset + maxVisible < torrents.length && (
        <Text dimColor>
          {"  "}... {torrents.length - scrollOffset - maxVisible} more below
        </Text>
      )}
    </Box>
  );
}
