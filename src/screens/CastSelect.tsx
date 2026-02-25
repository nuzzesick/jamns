import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import { Spinner } from "../components/index.js";
import { streamService, type CastDevice } from "../services/stream.service.js";
import type { Navigation } from "../hooks/useNavigation.js";

interface CastSelectProps {
  nav: Navigation;
}

export function CastSelect({ nav }: CastSelectProps) {
  const [devices, setDevices] = useState<CastDevice[] | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [casting, setCasting] = useState(false);

  useEffect(() => {
    streamService.onCastDevices((devs) => {
      setDevices(devs);
      if (devs.length === 0) {
        setError("No devices found on your network");
      }
    });

    streamService.onCastStarted(() => {
      nav.pop();
    });

    streamService.onCastError((err) => {
      setCasting(false);
      setError(err.message);
    });

    streamService.discoverCastDevices();
  }, []);

  useInput((input, key) => {
    if (casting) return;

    if (key.escape || input === "b") {
      nav.pop();
    }
    if (devices && devices.length > 0) {
      if (key.upArrow || input === "k") {
        setSelectedIndex((i) => Math.max(0, i - 1));
      }
      if (key.downArrow || input === "j") {
        setSelectedIndex((i) => Math.min(devices.length - 1, i + 1));
      }
      if (key.return) {
        setCasting(true);
        setError(null);
        streamService.startCast(devices[selectedIndex]!.id);
      }
    }
  });

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="magenta">
          Cast to TV
        </Text>
      </Box>

      {!devices && !error && <Spinner label="Searching for devices on your network..." />}

      {error && (
        <Box marginBottom={1}>
          <Text color="red">{error}</Text>
        </Box>
      )}

      {devices && devices.length > 0 && !casting && (
        <Box flexDirection="column">
          {devices.map((dev, i) => (
            <Box key={dev.id}>
              <Text
                color={i === selectedIndex ? "cyan" : undefined}
                bold={i === selectedIndex}
              >
                {i === selectedIndex ? "> " : "  "}
                {dev.name}
              </Text>
              <Text dimColor>
                {" "}({dev.protocol === "dlna" ? "DLNA" : "Chromecast"})
              </Text>
            </Box>
          ))}
        </Box>
      )}

      {casting && (
        <Box marginTop={1}>
          <Spinner label="Connecting to device..." />
        </Box>
      )}

      <Box marginTop={1}>
        <Text dimColor>
          {devices && devices.length > 0 && !casting
            ? "j/k to navigate | Enter to cast | Esc to cancel"
            : "Esc to go back"}
        </Text>
      </Box>
    </Box>
  );
}
