# Jamns

AI-first CLI streaming app. Search, stream, and cast movies & TV shows directly from your terminal.

![Bun](https://img.shields.io/badge/runtime-Bun-f472b6) ![Node.js](https://img.shields.io/badge/subprocess-Node.js-339933) ![TypeScript](https://img.shields.io/badge/lang-TypeScript-3178C6) ![Ink](https://img.shields.io/badge/UI-Ink%20(React)-61DAFB)

## Features

- **Search & browse** movies and TV shows via TMDB
- **Stream torrents** directly in your browser — no downloads to disk
- **AI recommendations** powered by Claude (Anthropic)
- **Subtitle support** via OpenSubtitles (auto-fetched, multiple languages)
- **Cast to TV** — DLNA (Samsung, LG, Sony, etc.) and Chromecast
- **Watchlist & history** — track what you've watched, save titles for later
- **Trending** — see what's popular right now
- **Keyboard-driven** — vim-style navigation throughout

## Prerequisites

- [Bun](https://bun.sh) (latest)
- [Node.js](https://nodejs.org) 18+ (required for the WebTorrent streaming subprocess)

## Setup

### 1. Clone and install

```bash
git clone https://github.com/yourusername/jamns.git
cd jamns
bun install
```

### 2. Configure environment

Create `~/.jamns/.env` with your API key:

```bash
mkdir -p ~/.jamns
cp .env.example ~/.jamns/.env
```

Edit `~/.jamns/.env`:

```env
# Required
ANTHROPIC_API_KEY=     # https://console.anthropic.com/

# Optional — enables subtitles
OPENSUBTITLES_API_KEY= # https://www.opensubtitles.com/en/consumers
OPENSUBTITLES_USERNAME=
OPENSUBTITLES_PASSWORD=
```

That's it — TMDB is built-in and all user data is stored locally. Only the Anthropic API key is needed for AI features.

### 3. Run

```bash
bun run dev
```

Or build and run the compiled version:

```bash
bun run build
bun dist/cli.js
```

## Usage

### Main menu

| Key | Action |
|-----|--------|
| `1` | Search for movies & TV shows |
| `2` | Browse trending content |
| `3` | AI Chat — get personalized recommendations |
| `4` | Watchlist |
| `5` | Watch history |
| `6` | Settings |
| `q` | Quit |

### Navigation (all screens)

| Key | Action |
|-----|--------|
| `j` / `k` | Move down / up |
| `Enter` | Select |
| `Esc` / `b` | Go back |

### Player (terminal)

| Key | Action |
|-----|--------|
| `q` | Stop and go back |
| `s` | Subtitles (select language) |
| `c` | Cast to TV |
| `o` | Open in browser |

### Player (browser)

| Key | Action |
|-----|--------|
| `Space` | Play / Pause |
| `F` | Fullscreen |
| `M` | Mute |
| `C` | Toggle subtitles |
| `Left` / `Right` | Seek -/+ 10s |
| `Up` / `Down` | Volume |
| `?` | Show all shortcuts |

## How it works

1. **Search** — Queries TMDB for metadata (posters, ratings, cast, seasons/episodes)
2. **Find torrents** — Searches multiple sources (YTS, 1337x, EZTV, TPB) in parallel, scores results by seeds + quality
3. **Stream** — WebTorrent downloads and streams the video over a local HTTP server
4. **Watch** — Opens a custom video player in your default browser
5. **Cast** — Optionally cast to any smart TV on your network via DLNA or Chromecast

User data (watchlist, history, preferences) is stored locally in `~/.jamns/data/` — no database or account required.

The streaming subprocess runs under Node.js (not Bun) because WebTorrent relies on libuv timers that Bun doesn't fully support yet.

## TV casting

Press `c` in the player to discover devices on your local network. Supported protocols:

- **DLNA/UPnP** — Samsung, LG, Sony, Panasonic, and most smart TVs
- **Chromecast** — Chromecast, Android TV, Google TV

Subtitles are automatically included when casting (SRT for DLNA, VTT for Chromecast).

Alternatively, the player shows a LAN URL you can open in any TV's browser directly.

## Project structure

```
src/
├── cli.tsx              # Entry point
├── app.tsx              # Screen router & navigation
├── config.ts            # Environment config
├── screens/             # All UI screens (Ink/React)
│   ├── Home.tsx
│   ├── Search.tsx
│   ├── SearchResults.tsx
│   ├── MediaDetail.tsx
│   ├── SeasonSelect.tsx
│   ├── EpisodeSelect.tsx
│   ├── QualitySelect.tsx
│   ├── Player.tsx
│   ├── SubtitleLangSelect.tsx
│   ├── CastSelect.tsx
│   ├── Trending.tsx
│   ├── AIChat.tsx
│   ├── Watchlist.tsx
│   ├── WatchHistory.tsx
│   └── Settings.tsx
├── services/
│   ├── tmdb.service.ts       # TMDB API
│   ├── ai.service.ts         # Claude AI chat
│   ├── torrent.service.ts    # Torrent search aggregator
│   ├── stream.service.ts     # Manages the stream worker process
│   ├── stream-worker.mjs     # Node.js subprocess (WebTorrent + HTTP servers)
│   ├── subtitle.service.ts   # OpenSubtitles API
│   ├── cast-manager.mjs      # DLNA & Chromecast casting
│   └── db.service.ts         # Local data storage (~/.jamns/data/)
├── scrapers/
│   ├── yts.scraper.ts        # YTS (movies)
│   ├── leetx.scraper.ts      # 1337x (movies + TV)
│   ├── eztv.scraper.ts       # EZTV (TV shows)
│   └── tpb.scraper.ts        # The Pirate Bay (movies + TV)
├── player/
│   └── index.html            # Browser video player
├── hooks/
│   └── useNavigation.ts      # Navigation stack
├── utils/
│   ├── quality.ts            # Quality/codec parsing & scoring
│   └── format.ts             # Text formatting helpers
├── components/               # Shared UI components
└── types/                    # TypeScript interfaces
```

## Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Run in development mode |
| `bun run build` | Build to `dist/` |

## License

MIT
