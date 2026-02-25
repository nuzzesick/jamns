import { spawn } from "child_process";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import open from "open";

export interface StreamStatus {
  state: "connecting" | "buffering" | "streaming" | "done" | "error";
  magnetUri: string;
  infoHash: string;
  name: string;
  progress: number;
  downloadSpeed: number;
  uploadSpeed: number;
  peers: number;
  downloaded: number;
  total: number;
  timeRemaining: number;
  streamUrl: string;
  lanPlayerUrl: string;
  ready: boolean;
  castDevice: string | null;
}

export interface CastDevice {
  id: string;
  name: string;
  protocol: "dlna" | "chromecast";
  address: string;
}

type StatusCallback = (status: StreamStatus) => void;
type EventCallback = () => void;
type ErrorCallback = (error: Error) => void;
type CastDevicesCallback = (devices: CastDevice[]) => void;
type CastStartedCallback = (deviceName: string) => void;

let worker: ReturnType<typeof spawn> | null = null;
let currentStatus: StreamStatus | null = null;

const listeners = {
  onReady: [] as EventCallback[],
  onProgress: [] as StatusCallback[],
  onError: [] as ErrorCallback[],
  onDone: [] as EventCallback[],
  onCastDevices: [] as CastDevicesCallback[],
  onCastStarted: [] as CastStartedCallback[],
  onCastStopped: [] as EventCallback[],
  onCastError: [] as ErrorCallback[],
};

function sendToWorker(msg: object) {
  if (worker?.stdin?.writable) {
    worker.stdin.write(JSON.stringify(msg) + "\n");
  }
}

function handleWorkerMessage(msg: any) {
  if (!currentStatus) return;

  switch (msg.type) {
    case "started":
      currentStatus.infoHash = msg.infoHash;
      currentStatus.name = msg.name;
      currentStatus.total = msg.total;
      currentStatus.streamUrl = msg.playerUrl;
      currentStatus.lanPlayerUrl = msg.lanPlayerUrl || "";
      currentStatus.state = "buffering";
      listeners.onProgress.forEach((cb) => cb({ ...currentStatus! }));
      break;

    case "progress":
      currentStatus.progress = msg.progress;
      currentStatus.downloadSpeed = msg.downloadSpeed;
      currentStatus.uploadSpeed = msg.uploadSpeed;
      currentStatus.peers = msg.peers;
      currentStatus.downloaded = msg.downloaded;
      currentStatus.timeRemaining = msg.timeRemaining;
      listeners.onProgress.forEach((cb) => cb({ ...currentStatus! }));
      break;

    case "ready":
      currentStatus.state = "streaming";
      currentStatus.ready = true;
      listeners.onReady.forEach((cb) => cb());
      open(msg.playerUrl).catch(() => {});
      break;

    case "done":
      currentStatus.state = "done";
      currentStatus.progress = 1;
      listeners.onDone.forEach((cb) => cb());
      break;

    case "error":
      currentStatus.state = "error";
      listeners.onError.forEach((cb) => cb(new Error(msg.error)));
      break;

    case "cast_devices":
      listeners.onCastDevices.forEach((cb) => cb(msg.devices));
      break;

    case "cast_started":
      if (currentStatus) currentStatus.castDevice = msg.deviceName;
      listeners.onCastStarted.forEach((cb) => cb(msg.deviceName));
      listeners.onProgress.forEach((cb) => cb({ ...currentStatus! }));
      break;

    case "cast_stopped":
      if (currentStatus) currentStatus.castDevice = null;
      listeners.onCastStopped.forEach((cb) => cb());
      listeners.onProgress.forEach((cb) => cb({ ...currentStatus! }));
      break;

    case "cast_error":
      listeners.onCastError.forEach((cb) => cb(new Error(msg.error)));
      break;
  }
}

export const streamService = {
  async startStream(
    magnetUri: string,
    _opts?: { subtitlePath?: string; autoOpen?: boolean },
  ): Promise<StreamStatus> {
    await this.stop();

    const dir = dirname(fileURLToPath(import.meta.url));
    const workerPath = join(dir, "stream-worker.mjs");

    currentStatus = {
      state: "connecting",
      magnetUri,
      infoHash: "",
      name: "",
      progress: 0,
      downloadSpeed: 0,
      uploadSpeed: 0,
      peers: 0,
      downloaded: 0,
      total: 0,
      timeRemaining: Infinity,
      streamUrl: "",
      lanPlayerUrl: "",
      ready: false,
      castDevice: null,
    };

    // Spawn Node.js subprocess for WebTorrent (Bun doesn't support libuv timers)
    worker = spawn("node", [workerPath], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    let buffer = "";
    worker.stdout!.setEncoding("utf-8");
    worker.stdout!.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          handleWorkerMessage(JSON.parse(line));
        } catch {}
      }
    });

    let stderrBuffer = "";
    worker.stderr!.setEncoding("utf-8");
    worker.stderr!.on("data", (data: string) => {
      stderrBuffer += data;
      // Forward any stderr as error (don't filter — real errors were being silently dropped)
      if (data.includes("Error") || data.includes("error") || data.includes("FATAL") || data.includes("throw")) {
        const err = new Error(`Worker: ${data.trim()}`);
        if (currentStatus) currentStatus.state = "error";
        listeners.onError.forEach((cb) => cb(err));
      }
    });

    worker.on("exit", (code) => {
      if (code !== 0 && currentStatus?.state !== "done") {
        const detail = stderrBuffer.trim() ? `: ${stderrBuffer.trim().slice(0, 200)}` : "";
        const err = new Error(`Stream worker exited with code ${code}${detail}`);
        if (currentStatus) currentStatus.state = "error";
        listeners.onError.forEach((cb) => cb(err));
      }
      worker = null;
    });

    sendToWorker({ type: "start", magnetUri });

    // Return immediately with "connecting" status — updates come via callbacks
    return { ...currentStatus };
  },

  getStatus(): StreamStatus | null {
    return currentStatus ? { ...currentStatus } : null;
  },

  sendSubtitle(path: string, langLabel?: string) {
    sendToWorker({ type: "subtitle", path, langLabel });
  },

  sendMetadata(metadata: Record<string, any>) {
    sendToWorker({ type: "metadata", metadata });
  },

  onReady(cb: EventCallback) { listeners.onReady.push(cb); },
  onProgress(cb: StatusCallback) { listeners.onProgress.push(cb); },
  onError(cb: ErrorCallback) { listeners.onError.push(cb); },
  onDone(cb: EventCallback) { listeners.onDone.push(cb); },

  discoverCastDevices() { sendToWorker({ type: "cast_discover" }); },
  startCast(deviceId: string) { sendToWorker({ type: "cast_start", deviceId }); },
  stopCast() { sendToWorker({ type: "cast_stop" }); },
  onCastDevices(cb: CastDevicesCallback) { listeners.onCastDevices.push(cb); },
  onCastStarted(cb: CastStartedCallback) { listeners.onCastStarted.push(cb); },
  onCastStopped(cb: EventCallback) { listeners.onCastStopped.push(cb); },
  onCastError(cb: ErrorCallback) { listeners.onCastError.push(cb); },

  async stop() {
    if (worker) {
      sendToWorker({ type: "stop" });
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(() => {
          worker?.kill("SIGKILL");
          resolve();
        }, 3000);
        worker?.on("exit", () => {
          clearTimeout(timeout);
          resolve();
        });
      });
      worker = null;
    }
    currentStatus = null;
    listeners.onReady = [];
    listeners.onProgress = [];
    listeners.onError = [];
    listeners.onDone = [];
    listeners.onCastDevices = [];
    listeners.onCastStarted = [];
    listeners.onCastStopped = [];
    listeners.onCastError = [];
  },
};
