#!/usr/bin/env node
// WebTorrent worker - runs under Node.js to avoid Bun libuv limitations.
// Communicates with the parent Bun process via JSON over stdin/stdout.

import WebTorrent from "webtorrent";
import { createServer } from "http";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { networkInterfaces } from "os";
import {
  discoverDevices,
  castToDevice,
  stopCasting,
  destroyAll as destroyCast,
  isActive as isCastActive,
  getActiveDeviceName,
  vttToSrt,
  getMimeType,
} from "./cast-manager.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));

const VIDEO_EXTENSIONS = [".mp4", ".mkv", ".avi", ".webm", ".mov", ".m4v"];

// Well-known public trackers — ensures WebTorrent can find peers even if
// the magnet URI's embedded trackers are dead or slow.
const PUBLIC_TRACKERS = [
  "udp://tracker.opentrackr.org:1337/announce",
  "udp://open.stealth.si:80/announce",
  "udp://tracker.openbittorrent.com:6969/announce",
  "udp://open.demonii.com:1337/announce",
  "udp://tracker.torrent.eu.org:451/announce",
  "udp://tracker.tiny-vps.com:6969/announce",
  "udp://tracker.moeking.me:6969/announce",
  "udp://tracker.dler.org:6969/announce",
  "udp://explodie.org:6969/announce",
  "udp://exodus.desync.com:6969/announce",
  "udp://p4p.arenabg.com:1337/announce",
  "udp://tracker.leechers-paradise.org:6969/announce",
  "udp://tracker.coppersurfer.tk:6969/announce",
  "wss://tracker.openwebtorrent.com",
  "wss://tracker.btorrent.xyz",
];

function findVideoFile(torrent) {
  let best = null;
  for (const file of torrent.files) {
    const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
    if (VIDEO_EXTENSIONS.includes(ext)) {
      if (!best || file.length > best.length) best = file;
    }
  }
  return best;
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function getLanIp() {
  const nets = networkInterfaces();
  // Prefer typical LAN ranges
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.internal || net.family !== "IPv4") continue;
      if (
        net.address.startsWith("192.168.") ||
        net.address.startsWith("10.") ||
        net.address.startsWith("172.")
      ) {
        return net.address;
      }
    }
  }
  // Fallback: first non-internal IPv4
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (!net.internal && net.family === "IPv4") return net.address;
    }
  }
  return "127.0.0.1";
}

function getPlayerHtml(streamUrl, subtitleUrl) {
  try {
    let html = readFileSync(join(__dirname, "../player/index.html"), "utf-8");
    html = html.replace(/\{\{STREAM_URL\}\}/g, streamUrl);
    html = html.replace(/\{\{SUBTITLE_URL\}\}/g, subtitleUrl || "");
    html = html.replace(/\{\{SUBTITLE_LABEL\}\}/g, subtitleLangLabel || "");
    html = html.replace(/\{\{MEDIA_TITLE\}\}/g, escapeHtml(mediaMetadata?.title || ""));
    html = html.replace(/\{\{MEDIA_YEAR\}\}/g, escapeHtml(String(mediaMetadata?.year || "")));
    html = html.replace(/\{\{MEDIA_RATING\}\}/g, mediaMetadata?.rating ? mediaMetadata.rating.toFixed(1) : "");
    html = html.replace(/\{\{MEDIA_OVERVIEW\}\}/g, escapeHtml(mediaMetadata?.overview || ""));
    html = html.replace(/\{\{MEDIA_GENRES\}\}/g, escapeHtml(mediaMetadata?.genres || ""));
    html = html.replace(/\{\{MEDIA_CAST\}\}/g, escapeHtml(mediaMetadata?.cast || ""));
    html = html.replace(/\{\{MEDIA_DIRECTOR\}\}/g, escapeHtml(mediaMetadata?.director || ""));
    html = html.replace(/\{\{MEDIA_RUNTIME\}\}/g, escapeHtml(mediaMetadata?.runtime || ""));
    html = html.replace(/\{\{MEDIA_POSTER\}\}/g, mediaMetadata?.posterUrl || "");
    html = html.replace(/\{\{MEDIA_BACKDROP\}\}/g, mediaMetadata?.backdropUrl || "");
    return html;
  } catch {
    return `<!DOCTYPE html>
<html><head><title>Jamns Player</title>
<style>body{margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh}
video{max-width:100%;max-height:100vh}</style></head>
<body><video src="${streamUrl}" autoplay controls playsinline></video></body></html>`;
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

let client = null;
let wtServer = null;
let playerServer = null;
let statusInterval = null;
let readyInterval = null;
let subtitleContent = null;
let subtitleLangLabel = "";
let mediaMetadata = null;
let currentVideoStreamUrl = null;
let currentVideoFileName = null;
let currentVideoFile = null;
let lanIp = null;
let lanVideoStreamUrl = null;
let lanPlayerBaseUrl = null;
let castingToDevice = null;

function handleStart(magnetUri) {
  client = new WebTorrent();

  client.on("error", (err) => {
    send({ type: "error", error: err.message });
  });

  // Create WebTorrent's built-in streaming server (v2 API: on client, not torrent)
  wtServer = client.createServer();

  // Inject CORS headers via emit wrapper on the inner http.Server
  // (WebTorrent v2's NodeServer doesn't expose standard EventEmitter methods)
  const innerServer = wtServer.server;
  const origEmit = innerServer.emit.bind(innerServer);
  innerServer.emit = function (event, ...args) {
    if (event === "request") {
      const [req, res] = args;
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Range, Content-Type");
      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return true;
      }
    }
    return origEmit(event, ...args);
  };

  // Bind to 0.0.0.0 so TVs on the LAN can reach the stream
  wtServer.listen(0, "0.0.0.0", () => {
    const wtPort = wtServer.address().port;

    client.add(magnetUri, { announce: PUBLIC_TRACKERS }, (torrent) => {
      const videoFile = findVideoFile(torrent);
      if (!videoFile) {
        send({ type: "error", error: "No video file found in torrent" });
        return;
      }

      currentVideoFileName = videoFile.name;
      currentVideoFile = videoFile;

      // WebTorrent v2 provides streamURL on each file
      const videoStreamUrl = `http://localhost:${wtPort}${videoFile.streamURL}`;
      currentVideoStreamUrl = videoStreamUrl;

      // Detect LAN IP for casting URLs
      lanIp = getLanIp();

      // Create a separate HTTP server for player page, subtitles, and cast API
      playerServer = createServer((req, res) => {
        handleRequest(req, res).catch((err) => {
          // Ignore stream close errors (browser seek, tab close)
          if (err.message?.includes("closed") || err.message?.includes("aborted") || res.destroyed) return;
          try {
            if (!res.headersSent) {
              res.writeHead(500, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ error: err.message }));
            }
          } catch {}
        });
      });

      // Bind to 0.0.0.0 for cast API accessibility
      playerServer.listen(0, "0.0.0.0", () => {
        const playerPort = playerServer.address().port;
        const playerUrl = `http://localhost:${playerPort}`;
        lanPlayerBaseUrl = `http://${lanIp}:${playerPort}`;
        // Cast URL serves video from the player server directly (avoids TV access issues)
        lanVideoStreamUrl = `${lanPlayerBaseUrl}/video`;

        send({
          type: "started",
          infoHash: torrent.infoHash,
          name: videoFile.name,
          total: videoFile.length,
          playerUrl,
          lanPlayerUrl: `${lanPlayerBaseUrl}/player`,
        });

        // Progress reporting
        statusInterval = setInterval(() => {
          send({
            type: "progress",
            progress: torrent.progress,
            downloadSpeed: torrent.downloadSpeed,
            uploadSpeed: torrent.uploadSpeed,
            peers: torrent.numPeers,
            downloaded: torrent.downloaded,
            timeRemaining: torrent.timeRemaining,
          });
        }, 1000);

        // Ready check: 2% or 5MB
        readyInterval = setInterval(() => {
          if (torrent.progress > 0.02 || torrent.downloaded > 5 * 1024 * 1024) {
            clearInterval(readyInterval);
            readyInterval = null;
            send({ type: "ready", playerUrl: `${playerUrl}/player` });
          }
        }, 500);

        torrent.on("done", () => {
          send({ type: "done" });
        });
      });
    });
  });
}

// ── Async request handler for player server ──

async function handleRequest(req, res) {
  const url = (req.url || "/").split("?")[0];

  // CORS preflight for all routes
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  // ── Player HTML ──
  if (url === "/" || url === "/player") {
    const subUrl = "/subtitles.vtt";
    const html = getPlayerHtml("/video", subUrl);
    res.writeHead(200, {
      "Content-Type": "text/html",
      "Content-Length": Buffer.byteLength(html),
    });
    res.end(html);
    return;
  }

  // ── Video stream (for DLNA/Chromecast casting) ──
  if (url === "/video") {
    if (!currentVideoFile) {
      res.writeHead(404);
      res.end("No video available");
      return;
    }

    const fileSize = currentVideoFile.length;
    const headers = {
      "Content-Type": "video/mp4",
      "Accept-Ranges": "bytes",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Range, Content-Type",
      "transferMode.dlna.org": "Streaming",
      "contentFeatures.dlna.org": "DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000",
    };

    if (req.method === "HEAD") {
      res.writeHead(200, { ...headers, "Content-Length": fileSize });
      res.end();
      return;
    }

    const range = req.headers.range;
    if (range) {
      const parts = range.replace("bytes=", "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunkSize = end - start + 1;

      res.writeHead(206, {
        ...headers,
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Content-Length": chunkSize,
      });
      const stream = currentVideoFile.createReadStream({ start, end });
      stream.on("error", () => {});
      stream.pipe(res).on("error", () => {});
      res.on("close", () => stream.destroy());
    } else {
      res.writeHead(200, { ...headers, "Content-Length": fileSize });
      const stream = currentVideoFile.createReadStream();
      stream.on("error", () => {});
      stream.pipe(res).on("error", () => {});
      res.on("close", () => stream.destroy());
    }
    return;
  }

  // ── VTT Subtitles ──
  if (url === "/subtitles.vtt") {
    if (subtitleContent) {
      const buf = Buffer.from(subtitleContent, "utf-8");
      res.writeHead(200, {
        "Content-Type": "text/vtt",
        "Content-Length": buf.length,
        "Access-Control-Allow-Origin": "*",
      });
      res.end(buf);
    } else {
      res.writeHead(404);
      res.end("");
    }
    return;
  }

  // ── SRT Subtitles (for DLNA TVs) ──
  if (url === "/subtitles.srt") {
    if (subtitleContent) {
      const srt = vttToSrt(subtitleContent);
      if (srt) {
        const buf = Buffer.from(srt, "utf-8");
        res.writeHead(200, {
          "Content-Type": "application/x-subrip",
          "Content-Length": buf.length,
          "Access-Control-Allow-Origin": "*",
        });
        res.end(buf);
      } else {
        res.writeHead(404);
        res.end("");
      }
    } else {
      res.writeHead(404);
      res.end("");
    }
    return;
  }

  // ── Cast API: Discover devices ──
  if (url === "/cast/devices" && req.method === "GET") {
    const devices = await discoverDevices(5000);
    const body = JSON.stringify({ devices });
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    });
    res.end(body);
    return;
  }

  // ── Cast API: Start casting ──
  if (url === "/cast/start" && req.method === "POST") {
    const reqBody = await readBody(req);
    const { deviceId } = JSON.parse(reqBody);
    await doCastStart(deviceId);
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    });
    res.end(JSON.stringify({ ok: true, device: castingToDevice }));
    return;
  }

  // ── Cast API: Stop casting ──
  if (url === "/cast/stop" && req.method === "POST") {
    await stopCasting();
    castingToDevice = null;
    send({ type: "cast_stopped" });
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  // ── Cast API: Status ──
  if (url === "/cast/status" && req.method === "GET") {
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    });
    res.end(
      JSON.stringify({
        casting: !!castingToDevice,
        device: castingToDevice,
      })
    );
    return;
  }

  // ── 404 ──
  res.writeHead(404);
  res.end("Not found");
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

// ── Cast helpers ──

async function doCastStart(deviceId) {
  const mimeType = getMimeType(currentVideoFileName);
  const opts = {
    videoUrl: lanVideoStreamUrl,
    subtitleVttUrl: subtitleContent ? `${lanPlayerBaseUrl}/subtitles.vtt` : null,
    subtitleSrtUrl: subtitleContent ? `${lanPlayerBaseUrl}/subtitles.srt` : null,
    subtitleLabel: subtitleLangLabel || "Subtitles",
    title: mediaMetadata?.title || currentVideoFileName || "Jamns Stream",
    mimeType,
  };

  await castToDevice(deviceId, opts);
  castingToDevice = getActiveDeviceName() || deviceId;
  send({ type: "cast_started", deviceName: castingToDevice });
}

// ── IPC handlers ──

function handleCastDiscover() {
  discoverDevices(5000)
    .then((devices) => send({ type: "cast_devices", devices }))
    .catch((err) => send({ type: "cast_error", error: err.message }));
}

function handleCastStart(deviceId) {
  doCastStart(deviceId).catch((err) =>
    send({ type: "cast_error", error: err.message })
  );
}

function handleCastStop() {
  stopCasting()
    .then(() => {
      castingToDevice = null;
      send({ type: "cast_stopped" });
    })
    .catch((err) => send({ type: "cast_error", error: err.message }));
}

async function handleStop() {
  // Stop casting gracefully before tearing down
  try {
    await stopCasting();
    destroyCast();
  } catch {}
  castingToDevice = null;

  if (statusInterval) { clearInterval(statusInterval); statusInterval = null; }
  if (readyInterval) { clearInterval(readyInterval); readyInterval = null; }
  if (playerServer) { playerServer.close(); playerServer = null; }
  if (wtServer) { wtServer.close(); wtServer = null; }
  if (client) { client.destroy(); client = null; }
  send({ type: "stopped" });
  process.exit(0);
}

function handleSubtitle(filePath, langLabel) {
  try {
    subtitleContent = readFileSync(filePath, "utf-8");
    if (langLabel) subtitleLangLabel = langLabel;
    send({ type: "subtitle_loaded" });
  } catch (err) {
    send({ type: "subtitle_error", error: err.message });
  }
}

function handleMetadata(metadata) {
  mediaMetadata = metadata;
  send({ type: "metadata_received" });
}

// Read JSON commands from stdin
let buffer = "";
process.stdin.setEncoding("utf-8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  const lines = buffer.split("\n");
  buffer = lines.pop() || "";

  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.type === "start") handleStart(msg.magnetUri);
      if (msg.type === "stop") handleStop();
      if (msg.type === "subtitle") handleSubtitle(msg.path, msg.langLabel);
      if (msg.type === "metadata") handleMetadata(msg.metadata);
      if (msg.type === "cast_discover") handleCastDiscover();
      if (msg.type === "cast_start") handleCastStart(msg.deviceId);
      if (msg.type === "cast_stop") handleCastStop();
    } catch {}
  }
});

process.stdin.on("end", () => {
  handleStop();
});

// Graceful shutdown
process.on("SIGTERM", handleStop);
process.on("SIGINT", handleStop);

// Catch unhandled errors and send them back to parent
process.on("uncaughtException", (err) => {
  send({ type: "error", error: `Uncaught: ${err.message}\n${err.stack}` });
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  // Stream close errors are expected (browser seek, tab close, TV disconnect)
  if (msg.includes("closed prematurely") || msg.includes("ECONNRESET") || msg.includes("aborted")) return;
  send({ type: "error", error: `Unhandled rejection: ${msg}` });
});
