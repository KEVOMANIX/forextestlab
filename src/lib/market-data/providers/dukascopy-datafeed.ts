import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";

/**
 * Dukascopy's classic binary datafeed, fetched through a restricted SSH command
 * on the Oracle machine (Dukascopy rate-limits the Lightsail and office IPs and
 * its newer JSON API now answers 202 with no body). The Oracle side
 * (/usr/local/bin/ftl-dukascopy-day) accepts exactly one
 * "SYMBOL/YYYY/MM/DD/BID_candles_min_1.bi5" path, downloads it and writes the
 * LZMA-decompressed records to stdout. Enabled by DUKASCOPY_DATAFEED_SSH.
 */

const DAY_MS = 86_400_000;
const RECORD_BYTES = 24;

export interface DatafeedCandle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface DatafeedConfig {
  remote: string;
  sshKey: string;
  knownHosts: string;
  /** Pause between files. Dukascopy allows roughly 10-15 files an hour per IP;
   * going faster gets the IP throttled (429s and stalled connections). */
  pauseMs: number;
}

export function datafeedConfig(): DatafeedConfig | undefined {
  const remote = process.env.DUKASCOPY_DATAFEED_SSH?.trim();
  if (!remote) return undefined;
  const home = os.homedir();
  return {
    remote,
    sshKey: process.env.DUKASCOPY_DATAFEED_SSH_KEY?.trim() || path.join(home, ".ssh", "datafeed_oracle"),
    knownHosts: process.env.TICK_STORE_KNOWN_HOSTS?.trim() || path.join(home, ".ssh", "ticks_known_hosts"),
    pauseMs: Number(process.env.DUKASCOPY_DATAFEED_PAUSE_MS || 240_000),
  };
}

/** Markets that trade through the weekend. */
const WEEKEND_MARKETS = new Set(["BTCUSD", "ETHUSD", "LTCUSD", "ADAUSD"]);

/** Catalogue symbols whose datafeed folder has a different name. */
const DATAFEED_CODES: Record<string, string> = { DXY: "DOLLARIDXUSD" };

/** Point sizes measured against stored candles; FX pairs follow the JPY rule. */
const POINT_SCALES: Record<string, number> = {
  XAUUSD: 1_000,
  XAGUSD: 1_000,
  DXY: 1_000,
  USA500IDXUSD: 1_000,
  USATECHIDXUSD: 1_000,
  USA30IDXUSD: 1_000,
  LIGHTCMDUSD: 1_000,
  ADAUSD: 1_000,
  BTCUSD: 10,
  ETHUSD: 10,
  LTCUSD: 10,
};

/** Prices in the datafeed are integers in points of this size. */
export function pointScale(symbol: string): number {
  const upper = symbol.toUpperCase();
  if (POINT_SCALES[upper]) return POINT_SCALES[upper];
  return upper.endsWith("JPY") ? 1_000 : 100_000;
}

export function dayFilePath(symbol: string, day: number): string {
  const date = new Date(day);
  // The datafeed's month folders are zero-based.
  return [
    DATAFEED_CODES[symbol.toUpperCase()] ?? symbol.toUpperCase(),
    date.getUTCFullYear(),
    String(date.getUTCMonth()).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
    "BID_candles_min_1.bi5",
  ].join("/");
}

/** Decode a day's traded minutes: big-endian int32 seconds, open, close, low, high, float32 volume. */
export function decodeDayCandles(buffer: Buffer, day: number, scale: number): DatafeedCandle[] {
  const digits = Math.round(Math.log10(scale));
  const price = (offset: number) => Number((buffer.readInt32BE(offset) / scale).toFixed(digits));
  const candles: DatafeedCandle[] = [];
  for (let offset = 0; offset + RECORD_BYTES <= buffer.length; offset += RECORD_BYTES) {
    const volume = Number(buffer.readFloatBE(offset + 20).toPrecision(6));
    // Zero-volume minutes are flat filler (weekends, closed sessions); the
    // stored data has never included them.
    if (volume <= 0) continue;
    candles.push({
      timestamp: day + buffer.readInt32BE(offset) * 1000,
      open: price(offset + 4),
      close: price(offset + 8),
      low: price(offset + 12),
      high: price(offset + 16),
      volume,
    });
  }
  return candles;
}

class DatafeedError extends Error {
  constructor(message: string, readonly code: number | null) {
    super(message);
  }
}

function fetchDay(config: DatafeedConfig, filePath: string): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    execFile(
      "ssh",
      [
        "-i", config.sshKey,
        "-o", "IdentitiesOnly=yes",
        "-o", `UserKnownHostsFile=${config.knownHosts}`,
        "-o", "StrictHostKeyChecking=yes",
        "-o", "BatchMode=yes",
        "-o", "ConnectTimeout=15",
        config.remote,
        filePath,
      ],
      { encoding: "buffer", maxBuffer: 4 * 1024 * 1024, timeout: 120_000 },
      (error, stdout, stderr) => {
        if (!error) return resolve(stdout);
        const code = typeof error.code === "number" ? error.code : null;
        if (code === 4) return resolve(null); // not published
        reject(new DatafeedError(`${filePath}: ${String(stderr).trim() || error.message}`, code));
      },
    );
  });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Completed UTC days in [from, to), one file per day, paced and retried on 429. */
export async function downloadDatafeedCandles(
  config: DatafeedConfig,
  symbol: string,
  from: number,
  to: number,
  log: (message: string) => void = () => undefined,
): Promise<DatafeedCandle[]> {
  const scale = pointScale(symbol);
  const lastCompleteDay = Math.floor(Date.now() / DAY_MS) * DAY_MS; // exclusive
  const end = Math.min(to, lastCompleteDay);
  const candles: DatafeedCandle[] = [];
  const weekendTrading = WEEKEND_MARKETS.has(symbol.toUpperCase());
  for (let day = Math.floor(from / DAY_MS) * DAY_MS; day < end; day += DAY_MS) {
    // Saturday files of markets closed at the weekend are flat filler.
    if (!weekendTrading && new Date(day).getUTCDay() === 6) continue;
    const filePath = dayFilePath(symbol, day);
    let buffer: Buffer | null = null;
    for (let attempt = 1; ; attempt += 1) {
      try {
        buffer = await fetchDay(config, filePath);
        break;
      } catch (error) {
        // Throttling clears with time, so wait it out (up to ~4 hours per file).
        if (attempt >= 25) throw error;
        const minutes = Math.min(attempt * 2, 10);
        log(`  ${(error as Error).message}; retrying in ${minutes} min.`);
        await wait(minutes * 60_000);
      }
    }
    if (buffer) {
      for (const candle of decodeDayCandles(buffer, day, scale)) {
        if (candle.timestamp >= from && candle.timestamp < to) candles.push(candle);
      }
    }
    await wait(config.pauseMs);
  }
  return candles;
}
