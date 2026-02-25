import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import type { Navigation } from "../hooks/useNavigation.js";

const LANGUAGES = [
  { code: "none", label: "No subtitles" },
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "it", label: "Italian" },
  { code: "pt-br", label: "Portuguese (BR)" },
  { code: "pt-pt", label: "Portuguese (PT)" },
  { code: "nl", label: "Dutch" },
  { code: "pl", label: "Polish" },
  { code: "ru", label: "Russian" },
  { code: "ar", label: "Arabic" },
  { code: "zh-cn", label: "Chinese (Simplified)" },
  { code: "zh-tw", label: "Chinese (Traditional)" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "sv", label: "Swedish" },
  { code: "tr", label: "Turkish" },
  { code: "hi", label: "Hindi" },
  { code: "ro", label: "Romanian" },
  { code: "el", label: "Greek" },
  { code: "he", label: "Hebrew" },
  { code: "th", label: "Thai" },
  { code: "vi", label: "Vietnamese" },
];

interface SubtitleLangSelectProps {
  nav: Navigation;
  magnetUri: string;
  mediaTitle: string;
  quality: string;
  imdbId?: string;
  tmdbId?: number;
  mediaType?: "movie" | "tv";
  season?: number;
  episode?: number;
}

export function SubtitleLangSelect({
  nav, magnetUri, mediaTitle, quality, imdbId, tmdbId, mediaType, season, episode,
}: SubtitleLangSelectProps) {
  const [selectedIndex, setSelectedIndex] = useState(1); // Default to English
  const [scrollOffset, setScrollOffset] = useState(0);
  const maxVisible = 12;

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
        const next = Math.min(LANGUAGES.length - 1, i + 1);
        if (next >= scrollOffset + maxVisible)
          setScrollOffset(next - maxVisible + 1);
        return next;
      });
    }
    if (key.return) {
      const lang = LANGUAGES[selectedIndex];
      nav.push("player", {
        magnetUri,
        mediaTitle,
        quality,
        imdbId,
        tmdbId,
        mediaType,
        season,
        episode,
        subtitleLang: lang.code === "none" ? undefined : lang.code,
        subtitleLangLabel: lang.code === "none" ? undefined : lang.label,
      });
    }
  });

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="cyan">Subtitle Language</Text>
        <Text dimColor> - {mediaTitle}</Text>
      </Box>

      <Box flexDirection="column">
        {LANGUAGES
          .slice(scrollOffset, scrollOffset + maxVisible)
          .map((lang, i) => {
            const idx = scrollOffset + i;
            const isSelected = idx === selectedIndex;
            return (
              <Box key={lang.code}>
                <Text color={isSelected ? "cyan" : undefined} bold={isSelected}>
                  {isSelected ? "> " : "  "}{lang.label}
                </Text>
                <Text dimColor> ({lang.code})</Text>
              </Box>
            );
          })}
        {scrollOffset + maxVisible < LANGUAGES.length && (
          <Text dimColor>  ... {LANGUAGES.length - scrollOffset - maxVisible} more</Text>
        )}
      </Box>

      <Box marginTop={1}>
        <Text dimColor>j/k to navigate | Enter to select | Esc to go back</Text>
      </Box>
    </Box>
  );
}
