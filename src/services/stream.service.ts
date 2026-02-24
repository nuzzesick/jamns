import WebTorrent from "webtorrent";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import open from "open";

const VIDEO_EXTENSIONS = [".mp4", ".mkv", ".avi", ".webm", ".mov", ".m4v"];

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
  ready: boolean;
}

type StatusCallback = (status: StreamStatus) => void;
type EventCallback = () => void;
type ErrorCallback = (error: Error) => void;

let client: any = null;
let httpServer: any = null;
let currentStatus: StreamStatus | null = null;
let statusInterval: ReturnType<typeof setInterval> | null = null;

const listeners = {
  onReady: [] as EventCallback[],
  onProgress: [] as StatusCallback[],
  onError: [] as ErrorCallback[],
  onDone: [] as EventCallback[],
};

function getPlayerHtml(streamUrl: string, subtitleUrl?: string): string {
  try {
    const dir = dirname(fileURLToPath(import.meta.url));
    let html = readFileSync(join(dir, "../player/index.html"), "utf-8");
    html = html.replace("{{STREAM_URL}}", streamUrl);
    html = html.replace("{{SUBTITLE_URL}}", subtitleUrl ?? "");
    html = html.replace(
      "{{SUBTITLE_TRACK}}",
      subtitleUrl
        ? `<track kind="subtitles" src="${subtitleUrl}" srclang="en" label="English" default>`
        : "",
    );
    return html;
  } catch {
    return `<!DOCTYPE html>
<html><head><title>Jamns Player</title>
<style>body{margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh}
video{max-width:100%;max-height:100vh}</style></head>
<body><video src="${streamUrl}" autoplay controls>${subtitleUrl ? `<track kind="subtitles" src="${subtitleUrl}" default>` : ""}</video></body></html>`;
  }
}

function findVideoFile(torrent: any): any | null {
  let best: any = null;
  for (const file of torrent.files) {
    const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
    if (VIDEO_EXTENSIONS.includes(ext)) {
      if (!best || file.length > best.length) {
        best = file;
      }
    }
  }
  return best;
}

export const streamService = {
  async startStream(
    magnetUri: string,
    opts?: { subtitlePath?: string; autoOpen?: boolean },
  ): Promise<StreamStatus> {
    await this.stop();

    return new Promise((resolve, reject) => {
      client = new WebTorrent();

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
        ready: false,
      };

      client.add(magnetUri, (torrent: any) => {
        const videoFile = findVideoFile(torrent);
        if (!videoFile) {
          const err = new Error("No video file found in torrent");
          currentStatus!.state = "error";
          listeners.onError.forEach((cb) => cb(err));
          reject(err);
          return;
        }

        currentStatus!.infoHash = torrent.infoHash;
        currentStatus!.name = videoFile.name;
        currentStatus!.total = videoFile.length;
        currentStatus!.state = "buffering";

        const fileIndex = torrent.files.indexOf(videoFile);

        // Use WebTorrent's built-in createServer
        const server = torrent.createServer();
        httpServer = server;

        server.listen(0, () => {
          const port = server.address().port;
          // WebTorrent's server serves files at /{torrentIndex}/{fileIndex}
          const rawStreamUrl = `/0/${fileIndex}`;
          const playerUrl = `http://localhost:${port}`;
          currentStatus!.streamUrl = playerUrl;

          // Intercept requests to add our player page
          const originalListeners = server.listeners("request").slice();
          server.removeAllListeners("request");
          server.on("request", (req: any, res: any) => {
            const url = req.url ?? "/";

            if (url === "/" || url === "/player") {
              const html = getPlayerHtml(rawStreamUrl);
              res.writeHead(200, {
                "Content-Type": "text/html",
                "Content-Length": Buffer.byteLength(html),
              });
              res.end(html);
              return;
            }

            // Delegate to WebTorrent's handler for video streaming
            for (const listener of originalListeners) {
              (listener as Function).call(server, req, res);
            }
          });

          // Progress tracking
          statusInterval = setInterval(() => {
            if (!currentStatus || !torrent) return;
            currentStatus.progress = torrent.progress;
            currentStatus.downloadSpeed = torrent.downloadSpeed;
            currentStatus.uploadSpeed = torrent.uploadSpeed;
            currentStatus.peers = torrent.numPeers;
            currentStatus.downloaded = torrent.downloaded;
            currentStatus.timeRemaining = torrent.timeRemaining;
            listeners.onProgress.forEach((cb) => cb({ ...currentStatus! }));
          }, 1000);

          // Ready once enough data is buffered
          const checkReady = setInterval(() => {
            if (torrent.progress > 0.02 || torrent.downloaded > 5 * 1024 * 1024) {
              clearInterval(checkReady);
              currentStatus!.state = "streaming";
              currentStatus!.ready = true;
              listeners.onReady.forEach((cb) => cb());

              if (opts?.autoOpen !== false) {
                open(`${playerUrl}/player`).catch(() => {});
              }
            }
          }, 500);

          torrent.on("done", () => {
            if (currentStatus) {
              currentStatus.state = "done";
              currentStatus.progress = 1;
            }
            listeners.onDone.forEach((cb) => cb());
          });

          resolve({ ...currentStatus! });
        });
      });

      client.on("error", (err: Error) => {
        if (currentStatus) currentStatus.state = "error";
        listeners.onError.forEach((cb) => cb(err));
        reject(err);
      });
    });
  },

  getStatus(): StreamStatus | null {
    return currentStatus ? { ...currentStatus } : null;
  },

  onReady(cb: EventCallback) { listeners.onReady.push(cb); },
  onProgress(cb: StatusCallback) { listeners.onProgress.push(cb); },
  onError(cb: ErrorCallback) { listeners.onError.push(cb); },
  onDone(cb: EventCallback) { listeners.onDone.push(cb); },

  async stop() {
    if (statusInterval) { clearInterval(statusInterval); statusInterval = null; }
    if (httpServer) { httpServer.close(); httpServer = null; }
    if (client) { client.destroy(); client = null; }
    currentStatus = null;
    listeners.onReady = [];
    listeners.onProgress = [];
    listeners.onError = [];
    listeners.onDone = [];
  },
};
