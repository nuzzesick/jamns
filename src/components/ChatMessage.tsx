import React from "react";
import { Box, Text } from "ink";
import { truncate } from "../utils/format.js";

interface ChatMessageProps {
  role: "user" | "assistant";
  content: string;
}

export function ChatMessage({ role, content }: ChatMessageProps) {
  const isUser = role === "user";

  return (
    <Box flexDirection="column" marginBottom={1}>
      <Text bold color={isUser ? "cyan" : "magenta"}>
        {isUser ? "You" : "Jamns AI"}:
      </Text>
      <Box paddingLeft={2}>
        <Text wrap="wrap">{content}</Text>
      </Box>
    </Box>
  );
}

interface RecommendationCardProps {
  title: string;
  year?: number;
  reason: string;
  index: number;
  isSelected?: boolean;
}

export function RecommendationCard({
  title,
  year,
  reason,
  index,
  isSelected = false,
}: RecommendationCardProps) {
  return (
    <Box paddingLeft={2}>
      <Text color={isSelected ? "cyan" : "yellow"} bold={isSelected}>
        {isSelected ? "> " : "  "}
        {index + 1}. {title}
        {year ? ` (${year})` : ""}
      </Text>
      <Text dimColor> - {truncate(reason, 60)}</Text>
    </Box>
  );
}
