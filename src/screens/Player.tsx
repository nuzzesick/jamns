import React from "react";
import { Box, Text, useInput, useApp } from "ink";
import { useStream } from "../hooks/useStream.js";
import { formatSpeed, formatFileSize } from "../utils/format.js";
import type { Navigation } from "../hooks/useNavigation.js";

interface PlayerProps {
  nav: Navigation;
  magnetUri: string;
  mediaTitle: string;
  quality: string;
}

function ProgressBar({ progress, width = 30 }: { progress: number; width?: number }) {
  const filled = Math.round(progress * width);
  const empty = width - filled;
  const bar = "\u2588".repeat(filled) + "\u2591".repeat(empty);
  const pct = (progress * 100).toFixed(1);
  return (
    <Text>
      [{bar}] {pct}%
    </Text>
  );
}

export function Player({ nav, magnetUri, mediaTitle, quality }: PlayerProps) {
  const { status, error, stop } = useStream(magnetUri);

  useInput(async (input, key) => {
    if (input === "q" || key.escape) {
      await stop();
      nav.pop();
    }
  });

  if (error) {
    return (
      <Box flexDirection="column" paddingLeft={2}>
        <Text bold color="red">
          Stream Error
        </Text>
        <Text color="red">{error}</Text>
        <Box marginTop={1}>
          <Text dimColor>Press q or Esc to go back</Text>
        </Box>
      </Box>
    );
  }

  const stateLabel = status?.state === "connecting"
    ? "Connecting to peers..."
    : status?.state === "buffering"
      ? "Buffering..."
      : status?.state === "streaming"
        ? "Streaming"
        : "Starting...";

  const stateColor = status?.state === "streaming"
    ? "green"
    : status?.state === "error"
      ? "red"
      : "yellow";

  return (
    <Box flexDirection="column" paddingLeft={2}>
      {/* Header */}
      <Box marginBottom={1}>
        <Text bold color="cyan">
          Now Playing: {mediaTitle}
        </Text>
        <Text dimColor> [{quality}]</Text>
      </Box>

      {/* Status */}
      <Box>
        <Text color={stateColor} bold>
          {status?.ready ? "\u25B6" : "\u25CF"} {stateLabel}
        </Text>
      </Box>

      {/* Progress */}
      {status && (
        <Box flexDirection="column" marginTop={1}>
          <ProgressBar progress={status.progress} />

          <Box gap={3} marginTop={1}>
            <Box>
              <Text bold>Peers: </Text>
              <Text color="cyan">{status.peers}</Text>
            </Box>
            <Box>
              <Text bold>DL: </Text>
              <Text color="green">{formatSpeed(status.downloadSpeed)}</Text>
            </Box>
            <Box>
              <Text bold>UL: </Text>
              <Text color="yellow">{formatSpeed(status.uploadSpeed)}</Text>
            </Box>
          </Box>

          <Box gap={3}>
            <Box>
              <Text bold>Downloaded: </Text>
              <Text>
                {formatFileSize(status.downloaded)} / {formatFileSize(status.total)}
              </Text>
            </Box>
            {status.timeRemaining < Infinity && status.timeRemaining > 0 && (
              <Box>
                <Text bold>ETA: </Text>
                <Text>{Math.ceil(status.timeRemaining / 1000)}s</Text>
              </Box>
            )}
          </Box>
        </Box>
      )}

      {/* Stream URL */}
      {status?.streamUrl && (
        <Box marginTop={1}>
          <Text dimColor>Player: </Text>
          <Text color="blue">{status.streamUrl}</Text>
        </Box>
      )}

      {status?.ready && (
        <Box marginTop={1}>
          <Text color="green" bold>
            Browser player opened! Watch in your browser.
          </Text>
        </Box>
      )}

      {/* Controls */}
      <Box marginTop={1}>
        <Text dimColor>q or Esc to stop streaming and go back</Text>
      </Box>
    </Box>
  );
}
