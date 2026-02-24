import React from "react";
import { Box, Text } from "ink";
import { useNavigation } from "./hooks/useNavigation.js";
import {
  Home,
  Search,
  SearchResults,
  MediaDetail,
  QualitySelect,
  Player,
  AIChat,
  Trending,
  WatchHistory,
  Watchlist,
  Settings,
} from "./screens/index.js";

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

      case "watchHistory":
        return <WatchHistory nav={nav} />;

      case "watchlist":
        return <Watchlist nav={nav} />;

      case "settings":
        return <Settings nav={nav} />;

      default:
        return <Text color="red">Unknown screen: {screen}</Text>;
    }
  };

  return <Box flexDirection="column">{renderScreen()}</Box>;
}
