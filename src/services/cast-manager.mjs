// Cast Manager — DLNA + Chromecast discovery and casting with subtitle support.
// Runs in the Node.js stream-worker subprocess.

import dlnacasts from "dlnacasts2";
import { Client as CastClient, DefaultMediaReceiver } from "castv2-client";
import { Bonjour } from "bonjour-service";

// ── State ──
let dlnaBrowser = null;
let bonjourInstance = null;
let chromecastBrowser = null;
const discoveredDevices = new Map(); // id -> device
let activeSession = null; // { protocol, device, player?, client? }

// ── Helpers ──

export function vttToSrt(vttContent) {
  if (!vttContent) return null;
  let body = vttContent
    .replace(/^WEBVTT[^\n]*\n\n?/, "")
    .replace(/(\d{2}:\d{2}:\d{2})\.(\d{3})/g, "$1,$2")
    .trim();

  const blocks = body.split(/\n\n+/).filter(b => b.trim());
  return blocks.map((block, i) => `${i + 1}\n${block}`).join("\n\n") + "\n";
}

export function getMimeType(filename) {
  if (!filename) return "video/mp4";
  const ext = filename.substring(filename.lastIndexOf(".")).toLowerCase();
  const map = {
    ".mp4": "video/mp4",
    ".mkv": "video/x-matroska",
    ".avi": "video/x-msvideo",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".m4v": "video/mp4",
  };
  return map[ext] || "video/mp4";
}

// ── Discovery ──

export function discoverDevices(timeoutMs = 5000) {
  return new Promise((resolve) => {
    discoveredDevices.clear();

    // DLNA via SSDP
    try {
      dlnaBrowser = dlnacasts();
      dlnaBrowser.on("update", (player) => {
        const id = `dlna:${player.host}:${player.name || "unknown"}`;
        discoveredDevices.set(id, {
          id,
          name: player.name || `DLNA Device (${player.host})`,
          protocol: "dlna",
          address: player.host,
          raw: player,
        });
      });
    } catch {
      // SSDP not available
    }

    // Chromecast via mDNS
    try {
      bonjourInstance = new Bonjour();
      chromecastBrowser = bonjourInstance.find({ type: "googlecast" }, (service) => {
        const address =
          service.addresses?.find((a) => !a.includes(":")) ||
          service.addresses?.[0];
        if (!address) return;

        const id = `chromecast:${service.name}`;
        discoveredDevices.set(id, {
          id,
          name: service.txt?.fn || service.name || `Chromecast (${address})`,
          protocol: "chromecast",
          address,
          port: service.port || 8009,
          raw: service,
        });
      });
    } catch {
      // mDNS not available
    }

    setTimeout(() => {
      stopDiscovery();
      resolve(
        Array.from(discoveredDevices.values()).map((d) => ({
          id: d.id,
          name: d.name,
          protocol: d.protocol,
          address: d.address,
        }))
      );
    }, timeoutMs);
  });
}

function stopDiscovery() {
  if (dlnaBrowser) {
    try { dlnaBrowser.destroy(); } catch {}
    dlnaBrowser = null;
  }
  if (chromecastBrowser) {
    try { chromecastBrowser.stop(); } catch {}
    chromecastBrowser = null;
  }
  if (bonjourInstance) {
    try { bonjourInstance.destroy(); } catch {}
    bonjourInstance = null;
  }
}

// ── DLNA Casting (raw SOAP — dlnacasts2's play() is broken for Samsung) ──

function escapeXml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildDlnaMetadata(opts) {
  const title = escapeXml(opts.title || "Jamns Stream");
  const videoUrl = escapeXml(opts.videoUrl);
  const protocolInfo = "http-get:*:video/mp4:DLNA.ORG_OP=01;DLNA.ORG_FLAGS=01700000000000000000000000000000";

  let subtitleTag = "";
  if (opts.subtitleSrtUrl) {
    const srtUrl = escapeXml(opts.subtitleSrtUrl);
    subtitleTag = `<sec:CaptionInfoEx sec:type="srt">${srtUrl}</sec:CaptionInfoEx>`;
  }

  return [
    `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/"`,
    ` xmlns:dc="http://purl.org/dc/elements/1.1/"`,
    ` xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"`,
    ` xmlns:sec="http://www.sec.co.kr/">`,
    `<item id="0" parentID="-1" restricted="1">`,
    `<dc:title>${title}</dc:title>`,
    `<upnp:class>object.item.videoItem.movie</upnp:class>`,
    `<res protocolInfo="${protocolInfo}">${videoUrl}</res>`,
    subtitleTag,
    `</item></DIDL-Lite>`,
  ].join("");
}

// Extract the AVTransport control URL from the device's XML description
async function getAvTransportControlUrl(device) {
  const xmlUrl = device.raw.xml;
  if (!xmlUrl) throw new Error("No device description URL");

  // Parse base URL from the XML URL
  const urlObj = new URL(xmlUrl);
  const base = `${urlObj.protocol}//${urlObj.host}`;

  // Fetch and parse device description to find AVTransport controlURL
  const res = await fetch(xmlUrl, { signal: AbortSignal.timeout(5000) });
  const xml = await res.text();

  // Find AVTransport service controlURL
  const avMatch = xml.match(
    /AVTransport[\s\S]*?<controlURL>([^<]+)<\/controlURL>/
  );
  if (avMatch) return `${base}${avMatch[1]}`;

  // Fallback: common Samsung path
  return `${base}/upnp/control/AVTransport1`;
}

async function soapAction(controlUrl, action, body) {
  const soap = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
  <s:Body>
    <u:${action} xmlns:u="urn:schemas-upnp-org:service:AVTransport:1">
      ${body}
    </u:${action}>
  </s:Body>
</s:Envelope>`;

  const res = await fetch(controlUrl, {
    method: "POST",
    headers: {
      "Content-Type": 'text/xml; charset="utf-8"',
      SOAPAction: `"urn:schemas-upnp-org:service:AVTransport:1#${action}"`,
    },
    body: soap,
    signal: AbortSignal.timeout(10000),
  });

  const text = await res.text();
  if (res.status !== 200) {
    // Extract UPnP error
    const codeMatch = text.match(/<errorCode>(\d+)<\/errorCode>/);
    const descMatch = text.match(/<errorDescription>([^<]*)<\/errorDescription>/);
    const code = codeMatch ? codeMatch[1] : res.status;
    const desc = descMatch ? descMatch[1] : "Unknown error";
    throw new Error(`${desc} (${code})`);
  }
  return text;
}

async function castDlna(device, opts) {
  const controlUrl = await getAvTransportControlUrl(device);

  const metadata = buildDlnaMetadata(opts);
  // The metadata in SOAP body must be XML-escaped
  const escapedMetadata = escapeXml(metadata);

  // 1. SetAVTransportURI
  await soapAction(controlUrl, "SetAVTransportURI", `
    <InstanceID>0</InstanceID>
    <CurrentURI>${escapeXml(opts.videoUrl)}</CurrentURI>
    <CurrentURIMetaData>${escapedMetadata}</CurrentURIMetaData>
  `);

  // 2. Play
  await soapAction(controlUrl, "Play", `
    <InstanceID>0</InstanceID>
    <Speed>1</Speed>
  `);

  activeSession = {
    protocol: "dlna",
    device,
    controlUrl,
  };
}

// ── Chromecast Casting ──

function castChromecast(device, opts) {
  return new Promise((resolve, reject) => {
    const client = new CastClient();
    let settled = false;

    const cleanup = (err) => {
      if (settled) return;
      settled = true;
      try { client.close(); } catch {}
      if (activeSession?.device?.id === device.id) activeSession = null;
      reject(err);
    };

    client.on("error", (err) => {
      cleanup(new Error(`Chromecast error: ${err.message || err}`));
    });

    const connectTimeout = setTimeout(() => {
      cleanup(new Error("Chromecast connection timed out"));
    }, 10000);

    client.connect(device.address, () => {
      clearTimeout(connectTimeout);

      client.launch(DefaultMediaReceiver, (err, player) => {
        if (err) {
          cleanup(new Error(`Chromecast launch failed: ${err.message || err}`));
          return;
        }

        const media = {
          contentId: opts.videoUrl,
          contentType: opts.mimeType || "video/mp4",
          streamType: "BUFFERED",
          metadata: {
            type: 0,
            metadataType: 0,
            title: opts.title || "Jamns Stream",
          },
        };

        // Add subtitle track if available
        if (opts.subtitleVttUrl) {
          media.tracks = [
            {
              trackId: 1,
              type: "TEXT",
              trackContentId: opts.subtitleVttUrl,
              trackContentType: "text/vtt",
              name: opts.subtitleLabel || "Subtitles",
              subtype: "SUBTITLES",
            },
          ];
        }

        const loadOptions = {
          autoplay: true,
        };

        if (media.tracks?.length > 0) {
          loadOptions.activeTrackIds = [1];
        }

        player.load(media, loadOptions, (err) => {
          if (err) {
            cleanup(new Error(`Chromecast load failed: ${err.message || err}`));
            return;
          }

          settled = true;
          activeSession = {
            protocol: "chromecast",
            device,
            client,
            player,
          };

          player.on("status", (status) => {
            if (status?.playerState === "IDLE" && status?.idleReason === "FINISHED") {
              activeSession = null;
            }
          });

          resolve();
        });
      });
    });
  });
}

// ── Public API ──

export async function castToDevice(deviceId, opts) {
  await stopCasting();

  const device = discoveredDevices.get(deviceId);
  if (!device) throw new Error(`Device not found: ${deviceId}`);

  if (device.protocol === "dlna") {
    await castDlna(device, opts);
  } else if (device.protocol === "chromecast") {
    await castChromecast(device, opts);
  } else {
    throw new Error(`Unknown protocol: ${device.protocol}`);
  }
}

export async function stopCasting() {
  if (!activeSession) return;

  try {
    if (activeSession.protocol === "dlna" && activeSession.controlUrl) {
      try {
        await soapAction(activeSession.controlUrl, "Stop", `<InstanceID>0</InstanceID>`);
      } catch {}
    } else if (activeSession.protocol === "chromecast") {
      if (activeSession.player) {
        await new Promise((resolve) => {
          activeSession.player.stop(() => resolve());
          setTimeout(resolve, 2000);
        });
      }
      if (activeSession.client) {
        try { activeSession.client.close(); } catch {}
      }
    }
  } catch {
    // Best effort cleanup
  }
  activeSession = null;
}

export function isActive() {
  return !!activeSession;
}

export function getActiveDeviceName() {
  return activeSession?.device?.name || null;
}

export function destroyAll() {
  stopDiscovery();
  stopCasting().catch(() => {});
}
