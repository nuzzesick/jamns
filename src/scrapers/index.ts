import { ytsScraper } from "./yts.scraper.js";
import { leetxScraper } from "./leetx.scraper.js";
import { eztvScraper } from "./eztv.scraper.js";
import { tpbScraper } from "./tpb.scraper.js";
import type { TorrentScraper } from "../types/index.js";

export const scrapers: TorrentScraper[] = [
  ytsScraper,
  leetxScraper,
  eztvScraper,
  tpbScraper,
];

export { ytsScraper, leetxScraper, eztvScraper, tpbScraper };
