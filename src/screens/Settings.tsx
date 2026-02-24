import React, { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import { Spinner } from "../components/index.js";
import { db } from "../services/index.js";
import type { Navigation } from "../hooks/useNavigation.js";

interface SettingsProps {
  nav: Navigation;
}

const QUALITY_OPTIONS = ["UHD_4K", "HD_1080P", "HD_720P", "SD_480P"] as const;
const QUALITY_LABELS: Record<string, string> = {
  UHD_4K: "4K Ultra HD",
  HD_1080P: "1080p Full HD",
  HD_720P: "720p HD",
  SD_480P: "480p SD",
};

interface Prefs {
  preferredQuality: string;
  preferredLang: string;
  subtitleLang: string;
  region: string;
  autoOpenBrowser: boolean;
  adultContent: boolean;
}

const settingsFields = [
  { key: "preferredQuality", label: "Preferred Quality" },
  { key: "region", label: "Region (ISO)" },
  { key: "preferredLang", label: "Language (ISO)" },
  { key: "subtitleLang", label: "Subtitle Language" },
  { key: "autoOpenBrowser", label: "Auto-open Browser" },
  { key: "adultContent", label: "Adult Content" },
] as const;

export function Settings({ nav }: SettingsProps) {
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        if (!db.isAvailable()) {
          setError("Database not configured. Set DATABASE_URL in ~/.jamns/.env");
          setLoading(false);
          return;
        }
        const p = await db.getPreferences();
        setPrefs(p as any);
      } catch (err: any) {
        setError(err.message ?? "Failed to load preferences");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useInput(async (input, key) => {
    if (key.escape || input === "b") {
      nav.pop();
      return;
    }

    if (key.upArrow || input === "k") {
      setSelectedIndex((i) => Math.max(0, i - 1));
    }
    if (key.downArrow || input === "j") {
      setSelectedIndex((i) => Math.min(settingsFields.length - 1, i + 1));
    }

    if (!prefs) return;

    const field = settingsFields[selectedIndex];
    if (key.return || input === " ") {
      const updated = { ...prefs };

      if (field.key === "preferredQuality") {
        const currentIdx = QUALITY_OPTIONS.indexOf(prefs.preferredQuality as any);
        const nextIdx = (currentIdx + 1) % QUALITY_OPTIONS.length;
        updated.preferredQuality = QUALITY_OPTIONS[nextIdx];
      } else if (field.key === "autoOpenBrowser") {
        updated.autoOpenBrowser = !prefs.autoOpenBrowser;
      } else if (field.key === "adultContent") {
        updated.adultContent = !prefs.adultContent;
      }

      setPrefs(updated);
      setSaving(true);
      try {
        await db.updatePreferences(updated as any);
      } catch { /* ignore */ }
      setSaving(false);
    }
  });

  if (loading) {
    return (
      <Box paddingLeft={2}>
        <Spinner label="Loading settings..." />
      </Box>
    );
  }

  return (
    <Box flexDirection="column" paddingLeft={2}>
      <Box marginBottom={1}>
        <Text bold color="cyan">Settings</Text>
        {saving && <Text color="yellow"> (saving...)</Text>}
      </Box>

      {error ? (
        <Text color="red">{error}</Text>
      ) : prefs ? (
        <Box flexDirection="column">
          {settingsFields.map((field, i) => {
            const isSelected = i === selectedIndex;
            let value: string;

            if (field.key === "preferredQuality") {
              value = QUALITY_LABELS[prefs.preferredQuality] ?? prefs.preferredQuality;
            } else if (field.key === "autoOpenBrowser" || field.key === "adultContent") {
              value = (prefs[field.key] as boolean) ? "Yes" : "No";
            } else {
              value = (prefs as any)[field.key] ?? "N/A";
            }

            return (
              <Box key={field.key}>
                <Text color={isSelected ? "cyan" : undefined} bold={isSelected}>
                  {isSelected ? "> " : "  "}
                  {field.label}:
                </Text>
                <Text color="yellow"> {value}</Text>
              </Box>
            );
          })}
        </Box>
      ) : null}

      <Box marginTop={1}>
        <Text dimColor>
          j/k to navigate | Enter/Space to toggle | Esc to go back
        </Text>
      </Box>
    </Box>
  );
}
