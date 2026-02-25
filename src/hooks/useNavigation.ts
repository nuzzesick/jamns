import { useState, useCallback, useMemo } from "react";

export type Screen =
  | "home"
  | "search"
  | "searchResults"
  | "trending"
  | "mediaDetail"
  | "seasonSelect"
  | "episodeSelect"
  | "qualitySelect"
  | "subtitleLangSelect"
  | "player"
  | "castSelect"
  | "watchHistory"
  | "watchlist"
  | "aiChat"
  | "settings"
  | "setup";

export interface ScreenEntry {
  screen: Screen;
  params: Record<string, any>;
}

export function useNavigation(initialScreen: Screen = "home") {
  const [stack, setStack] = useState<ScreenEntry[]>([
    { screen: initialScreen, params: {} },
  ]);

  const current = stack[stack.length - 1]!;

  const push = useCallback((screen: Screen, params: Record<string, any> = {}) => {
    setStack((s) => [...s, { screen, params }]);
  }, []);

  const pop = useCallback(() => {
    setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  }, []);

  const replace = useCallback((screen: Screen, params: Record<string, any> = {}) => {
    setStack((s) => [...s.slice(0, -1), { screen, params }]);
  }, []);

  const reset = useCallback((screen: Screen, params: Record<string, any> = {}) => {
    setStack([{ screen, params }]);
  }, []);

  const canGoBack = stack.length > 1;

  return useMemo(
    () => ({ current, push, pop, replace, reset, canGoBack, stack }),
    [current, push, pop, replace, reset, canGoBack, stack],
  );
}

export type Navigation = ReturnType<typeof useNavigation>;
