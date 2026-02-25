import { useState, useEffect, useCallback, useRef } from "react";
import { streamService, type StreamStatus } from "../services/stream.service.js";

export function useStream(magnetUri: string, autoStart = true) {
  const [status, setStatus] = useState<StreamStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  const start = useCallback(async () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setError(null);

    try {
      const initial = await streamService.startStream(magnetUri);

      // Register callbacks AFTER startStream (which calls stop() and clears listeners)
      streamService.onProgress((s) => setStatus({ ...s }));
      streamService.onError((err) => setError(err.message));
      streamService.onReady(() => {
        setStatus((prev) =>
          prev ? { ...prev, ready: true, state: "streaming" } : prev,
        );
      });

      setStatus(initial);
    } catch (err: any) {
      setError(err.message ?? "Failed to start stream");
    }
  }, [magnetUri]);

  const stop = useCallback(async () => {
    await streamService.stop();
    startedRef.current = false;
    setStatus(null);
  }, []);

  // Start once on mount (if autoStart), cleanup only on unmount
  useEffect(() => {
    if (autoStart) {
      start();
    }
    return () => {
      streamService.stop();
    };
  }, []); // empty deps — run once on mount, cleanup on unmount only

  return { status, error, start, stop };
}
