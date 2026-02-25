import Anthropic from "@anthropic-ai/sdk";
import { getConfig } from "../config.js";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic({ apiKey: getConfig().anthropicApiKey });
  }
  return client;
}

const SYSTEM_PROMPT = `You are Jamns, a movie and TV show recommendation assistant embedded in a CLI streaming app.

Your role:
- Help users discover movies and TV shows they'll love
- Understand natural language descriptions of what they want to watch
- Provide personalized recommendations based on their watch history and preferences
- Be conversational, enthusiastic about film/TV, but concise (CLI = limited screen space)

When recommending content:
- Always include TMDB IDs when you know them
- Give a brief, compelling reason for each recommendation (1-2 sentences max)
- Don't recommend things they've already watched
- Recommend more of what they rated highly
- Keep text responses under 200 words (terminal-friendly)`;

interface SearchInterpretation {
  searchTerms: string[];
  tmdbIds: number[];
  explanation: string;
}

interface Recommendation {
  tmdbId: number;
  title: string;
  year?: number;
  mediaType: "movie" | "tv";
  reason: string;
}

interface ChatResponse {
  response: string;
  recommendations: Recommendation[];
}

interface WatchHistoryContext {
  title: string;
  year?: number;
  rating?: number | null;
  mediaType: string;
}

export const aiService = {
  isAvailable(): boolean {
    try {
      return !!getConfig().anthropicApiKey;
    } catch {
      return false;
    }
  },

  async interpretSearch(
    userQuery: string,
    watchHistory: WatchHistoryContext[] = [],
  ): Promise<SearchInterpretation> {
    const historyContext = watchHistory.length > 0
      ? `\nUser's recent watch history (for context): ${JSON.stringify(watchHistory.slice(0, 10))}`
      : "";

    try {
      const response = await getClient().messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 512,
        system: `You are a search query interpreter for a movie/TV database. Given a natural language query, extract structured search parameters. Respond ONLY with valid JSON matching this schema:
{
  "searchTerms": ["term1", "term2"],
  "tmdbIds": [],
  "explanation": "Brief explanation of your interpretation"
}

The searchTerms should be concrete movie/show titles or keywords that would work with TMDB's search API. If the user describes a vibe/mood, translate that into specific titles.${historyContext}`,
        messages: [{ role: "user", content: userQuery }],
      });

      const text = response.content[0].type === "text" ? response.content[0].text : "";
      // Extract JSON from response
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          searchTerms: parsed.searchTerms ?? [userQuery],
          tmdbIds: parsed.tmdbIds ?? [],
          explanation: parsed.explanation ?? "",
        };
      }
      return { searchTerms: [userQuery], tmdbIds: [], explanation: "" };
    } catch {
      // Fallback: just use the raw query
      return { searchTerms: [userQuery], tmdbIds: [], explanation: "" };
    }
  },

  async chat(
    messages: { role: "user" | "assistant"; content: string }[],
    context: {
      watchHistory?: WatchHistoryContext[];
      preferences?: { region?: string; preferredLang?: string };
    } = {},
  ): Promise<ChatResponse> {
    const contextParts: string[] = [SYSTEM_PROMPT];

    if (context.watchHistory && context.watchHistory.length > 0) {
      contextParts.push(
        `\nUser's watch history (most recent first):\n${JSON.stringify(context.watchHistory.slice(0, 20))}`,
      );
    }
    if (context.preferences) {
      contextParts.push(`\nUser preferences: ${JSON.stringify(context.preferences)}`);
    }

    contextParts.push(`\nWhen recommending, include a JSON block at the end of your response in this format:
\`\`\`json
{"recommendations": [{"tmdbId": 123, "title": "Movie", "year": 2024, "mediaType": "movie", "reason": "Because..."}]}
\`\`\`
Only include this JSON if you're making specific recommendations. If just chatting, skip it.`);

    try {
      const response = await getClient().messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1024,
        system: contextParts.join("\n"),
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      });

      const text = response.content[0].type === "text" ? response.content[0].text : "";

      // Extract recommendations JSON if present
      let recommendations: Recommendation[] = [];
      const jsonMatch = text.match(/```json\s*([\s\S]*?)```/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[1]);
          recommendations = parsed.recommendations ?? [];
        } catch { /* ignore parse error */ }
      }

      // Clean response text (remove the JSON block)
      const cleanResponse = text.replace(/```json[\s\S]*?```/g, "").trim();

      return { response: cleanResponse, recommendations };
    } catch (err: any) {
      const msg = err.message ?? "Unknown error";
      const isCredits = msg.includes("credit") || msg.includes("balance") || msg.includes("billing") || err.status === 402;
      const hint = isCredits
        ? "Your Anthropic API key has no credits. Add credits at https://console.anthropic.com/settings/billing"
        : msg;
      return {
        response: `AI unavailable: ${hint}`,
        recommendations: [],
      };
    }
  },

  async getQuickRecommendations(opts: {
    mood?: string;
    genre?: string;
    similarTo?: string;
    watchHistory?: WatchHistoryContext[];
  }): Promise<Recommendation[]> {
    const parts: string[] = [];
    if (opts.mood) parts.push(`Mood: ${opts.mood}`);
    if (opts.genre) parts.push(`Genre: ${opts.genre}`);
    if (opts.similarTo) parts.push(`Similar to: ${opts.similarTo}`);

    const query = parts.join(". ") || "Recommend something great for tonight";

    const result = await this.chat(
      [{ role: "user", content: `${query}. Give me 5 recommendations.` }],
      { watchHistory: opts.watchHistory },
    );

    return result.recommendations;
  },
};
