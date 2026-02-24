import React from "react";
import { Box, Text, useInput } from "ink";
import { useNavigation } from "./hooks/useNavigation.js";
import { Home, Search, SearchResults, MediaDetail, QualitySelect, Player, AIChat, Trending } from "./screens/index.js";
import type { Navigation } from "./hooks/useNavigation.js";

export function App() {
  const nav = useNavigation("home");
  const { screen, params } = nav.current;

  const renderScreen = () => {
    switch (screen) {
      case "home":
        return <Home nav={nav} />;

      case "search":
        return <Search nav={nav} />;

      case "searchResults":
        return (
          <SearchResults
            nav={nav}
            query={params.query ?? ""}
            results={params.results ?? []}
          />
        );

      case "mediaDetail":
        return (
          <MediaDetail
            nav={nav}
            tmdbId={params.tmdbId}
            mediaType={params.mediaType}
          />
        );

      case "qualitySelect":
        return (
          <QualitySelect
            nav={nav}
            torrents={params.torrents ?? []}
            mediaTitle={params.mediaTitle ?? ""}
          />
        );

      case "player":
        return (
          <Player
            nav={nav}
            magnetUri={params.magnetUri ?? ""}
            mediaTitle={params.mediaTitle ?? ""}
            quality={params.quality ?? ""}
          />
        );

      case "trending":
        return <Trending nav={nav} />;

      case "aiChat":
        return <AIChat nav={nav} />;

      // Placeholder screens for features not yet implemented
      case "watchlist":
      case "watchHistory":
      case "settings":
        return <PlaceholderScreen name={screen} nav={nav} />;

      default:
        return <Text color="red">Unknown screen: {screen}</Text>;
    }
  };

  return <Box flexDirection="column">{renderScreen()}</Box>;
}

function PlaceholderScreen({ name, nav }: { name: string; nav: Navigation }) {
  useInput((_input, key) => {
    if (key.escape) nav.pop();
  });

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Text bold color="yellow">
        {name.charAt(0).toUpperCase() + name.slice(1)}
      </Text>
      <Text dimColor>Coming soon... Press Esc to go back.</Text>
    </Box>
  );
}
