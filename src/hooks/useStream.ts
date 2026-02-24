import { useState, useEffect, useCallback } from "react";
import { streamService, type StreamStatus } from "../services/stream.service.js";

export function useStream(magnetUri: string, autoStart = true) {
  const [status, setStatus] = useState<StreamStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  const start = useCallback(async () => {
    if (started) return;
    setStarted(true);
    setError(null);

    try {
      streamService.onProgress((s) => setStatus({ ...s }));
      streamService.onError((err) => setError(err.message));
      streamService.onReady(() => {
        setStatus((prev) =>
          prev ? { ...prev, ready: true, state: "streaming" } : prev,
        );
      });

      const initial = await streamService.startStream(magnetUri);
      setStatus(initial);
    } catch (err: any) {
      setError(err.message ?? "Failed to start stream");
    }
  }, [magnetUri, started]);

  const stop = useCallback(async () => {
    await streamService.stop();
    setStarted(false);
    setStatus(null);
  }, []);

  useEffect(() => {
    if (autoStart && !started) {
      start();
    }
    return () => {
      // Cleanup on unmount
      streamService.stop();
    };
  }, [autoStart, started, start]);

  return { status, error, start, stop };
}
