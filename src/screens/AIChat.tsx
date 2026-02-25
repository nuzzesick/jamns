import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import { TextInput } from "@inkjs/ui";
import { ChatMessage, RecommendationCard } from "../components/ChatMessage.js";
import { Spinner } from "../components/index.js";
import { aiService } from "../services/ai.service.js";
import { tmdb } from "../services/index.js";
import type { Navigation } from "../hooks/useNavigation.js";

interface Message {
  role: "user" | "assistant";
  content: string;
  recommendations?: { tmdbId: number; title: string; year?: number; mediaType: "movie" | "tv"; reason: string }[];
}

interface AIChatProps {
  nav: Navigation;
}

export function AIChat({ nav }: AIChatProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Hey! I'm your AI movie buddy. Tell me what you're in the mood for, or ask me anything about movies and TV shows. Try something like \"I want a mind-bending thriller\" or \"What should I watch tonight?\"",
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [recSelectMode, setRecSelectMode] = useState(false);
  const [recIndex, setRecIndex] = useState(0);
  const [activeRecs, setActiveRecs] = useState<Message["recommendations"]>([]);

  useInput((input, key) => {
    if (key.escape) {
      if (recSelectMode) {
        setRecSelectMode(false);
      } else {
        nav.pop();
      }
    }

    if (recSelectMode && activeRecs && activeRecs.length > 0) {
      if (key.upArrow || input === "k") {
        setRecIndex((i) => Math.max(0, i - 1));
      }
      if (key.downArrow || input === "j") {
        setRecIndex((i) => Math.min(activeRecs.length - 1, i + 1));
      }
      if (key.return) {
        const rec = activeRecs[recIndex];
        if (rec) {
          nav.push("mediaDetail", {
            tmdbId: rec.tmdbId,
            mediaType: rec.mediaType,
          });
        }
      }
    }
  }, { isActive: recSelectMode || loading });

  const handleSubmit = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || loading) return;

    const userMessage: Message = { role: "user", content: trimmed };
    setMessages((prev) => [...prev, userMessage]);
    setLoading(true);
    setRecSelectMode(false);

    try {
      const chatMessages = [...messages, userMessage].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const result = await aiService.chat(chatMessages);

      const assistantMessage: Message = {
        role: "assistant",
        content: result.response,
        recommendations: result.recommendations,
      };

      setMessages((prev) => [...prev, assistantMessage]);

      if (result.recommendations.length > 0) {
        setActiveRecs(result.recommendations);
        setRecSelectMode(true);
        setRecIndex(0);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Error: ${err.message ?? "Something went wrong"}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Show only last few messages to keep the screen manageable
  const visibleMessages = messages.slice(-6);

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="magenta">
          AI Recommendations
        </Text>
      </Box>

      {/* Messages */}
      <Box flexDirection="column" marginBottom={1}>
        {visibleMessages.map((msg, i) => (
          <Box key={i} flexDirection="column">
            <ChatMessage role={msg.role} content={msg.content} />
            {msg.recommendations && msg.recommendations.length > 0 && (
              <Box flexDirection="column" marginBottom={1}>
                {msg.recommendations.map((rec, j) => (
                  <RecommendationCard
                    key={rec.tmdbId}
                    title={rec.title}
                    year={rec.year}
                    reason={rec.reason}
                    index={j}
                    isSelected={
                      recSelectMode &&
                      msg === visibleMessages[visibleMessages.length - 1] &&
                      j === recIndex
                    }
                  />
                ))}
              </Box>
            )}
          </Box>
        ))}
      </Box>

      {/* Input or Loading */}
      {loading ? (
        <Spinner label="Thinking..." />
      ) : recSelectMode ? (
        <Text dimColor>
          j/k to navigate recommendations | Enter to view details | Esc to continue chatting
        </Text>
      ) : (
        <Box>
          <Text bold color="yellow">{"> "}</Text>
          <TextInput
            placeholder="Ask me anything about movies..."
            onSubmit={handleSubmit}
          />
        </Box>
      )}

      <Box marginTop={1}>
        <Text dimColor>Esc to go back to menu</Text>
      </Box>
    </Box>
  );
}
