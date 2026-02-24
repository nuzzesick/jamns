import React from "react";
import { Box, Text, useApp, useInput } from "ink";
import { Header } from "../components/index.js";
import type { Navigation } from "../hooks/useNavigation.js";

interface HomeProps {
  nav: Navigation;
}

const menuItems = [
  { key: "1", label: "Search", desc: "Find movies & TV shows", screen: "search" as const },
  { key: "2", label: "Trending", desc: "What's popular right now", screen: "trending" as const },
  { key: "3", label: "AI Chat", desc: "Get personalized recommendations", screen: "aiChat" as const },
  { key: "4", label: "Watchlist", desc: "Your saved titles", screen: "watchlist" as const },
  { key: "5", label: "History", desc: "Previously watched", screen: "watchHistory" as const },
  { key: "6", label: "Settings", desc: "Preferences & config", screen: "settings" as const },
];

export function Home({ nav }: HomeProps) {
  const { exit } = useApp();
  const [selected, setSelected] = React.useState(0);

  useInput((input, key) => {
    if (key.upArrow || input === "k") {
      setSelected((i) => Math.max(0, i - 1));
    }
    if (key.downArrow || input === "j") {
      setSelected((i) => Math.min(menuItems.length - 1, i + 1));
    }
    if (key.return) {
      nav.push(menuItems[selected]!.screen);
    }
    // Number shortcuts
    const num = parseInt(input);
    if (num >= 1 && num <= menuItems.length) {
      nav.push(menuItems[num - 1]!.screen);
    }
    if (input === "q") {
      exit();
    }
  });

  return (
    <Box flexDirection="column">
      <Header />
      <Box flexDirection="column" paddingLeft={2} gap={0}>
        {menuItems.map((item, i) => (
          <Box key={item.key}>
            <Text
              color={i === selected ? "cyan" : undefined}
              bold={i === selected}
            >
              {i === selected ? "> " : "  "}
              [{item.key}] {item.label}
            </Text>
            <Text dimColor> - {item.desc}</Text>
          </Box>
        ))}
      </Box>
      <Box marginTop={1} paddingLeft={2}>
        <Text dimColor>
          j/k to navigate | Enter or 1-6 to select | q to quit
        </Text>
      </Box>
    </Box>
  );
}
