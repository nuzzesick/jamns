import React from "react";
import { Box, Text } from "ink";
import { TorrentList } from "../components/TorrentList.js";
import type { Navigation } from "../hooks/useNavigation.js";
import type { TorrentResult, TorrentsByQuality } from "../types/index.js";

interface QualitySelectProps {
  nav: Navigation;
  torrents: TorrentResult[];
  mediaTitle: string;
}

export function QualitySelect({ nav, torrents, mediaTitle }: QualitySelectProps) {
  // Group by quality for display headers
  const groups: Record<string, TorrentResult[]> = {};
  for (const t of torrents) {
    const key = t.quality === "unknown" ? "Other" : t.quality;
    if (!groups[key]) groups[key] = [];
    groups[key].push(t);
  }

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="cyan">
          Select Quality - {mediaTitle}
        </Text>
      </Box>

      <Box marginBottom={1}>
        <Text dimColor>
          {torrents.length} torrent{torrents.length !== 1 ? "s" : ""} available
          {" | "}Sorted by quality and seeds
        </Text>
      </Box>

      <TorrentList
        torrents={torrents}
        onSelect={(torrent) => {
          nav.push("player", {
            magnetUri: torrent.magnetUri,
            mediaTitle,
            quality: torrent.quality,
            torrent,
          });
        }}
        onBack={() => nav.pop()}
      />

      <Box marginTop={1}>
        <Text dimColor>
          j/k to navigate | Enter to stream | Esc to go back
        </Text>
      </Box>
    </Box>
  );
}
