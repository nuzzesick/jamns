declare module "webtorrent" {
  class WebTorrent {
    constructor(opts?: any);
    add(torrentId: string, callback?: (torrent: WebTorrent.Torrent) => void): WebTorrent.Torrent;
    on(event: string, callback: (...args: any[]) => void): this;
    destroy(callback?: () => void): void;
    get downloadSpeed(): number;
    get uploadSpeed(): number;
  }

  namespace WebTorrent {
    interface Torrent {
      infoHash: string;
      name: string;
      files: TorrentFile[];
      progress: number;
      downloadSpeed: number;
      uploadSpeed: number;
      numPeers: number;
      downloaded: number;
      uploaded: number;
      timeRemaining: number;
      length: number;
      done: boolean;
      destroy(callback?: () => void): void;
      on(event: string, callback: (...args: any[]) => void): this;
      createServer(opts?: any): any;
    }

    interface TorrentFile {
      name: string;
      path: string;
      length: number;
      createReadStream(opts?: { start?: number; end?: number }): NodeJS.ReadableStream;
    }

    type Instance = WebTorrent;
  }

  export = WebTorrent;
}
