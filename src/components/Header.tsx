import React from "react";
import { Box, Text } from "ink";
import BigText from "ink-big-text";
import Gradient from "ink-gradient";

interface HeaderProps {
  showSubtitle?: boolean;
}

export function Header({ showSubtitle = true }: HeaderProps) {
  return (
    <Box flexDirection="column" alignItems="center" marginBottom={1}>
      <Gradient name="passion">
        <BigText text="JAMNS" font="chrome" />
      </Gradient>
      {showSubtitle && (
        <Text dimColor>Stream smart. Watch anything.</Text>
      )}
    </Box>
  );
}
