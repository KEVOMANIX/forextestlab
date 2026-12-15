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
  /** Pause between files, to stay under Dukascopy's per-IP allowance. */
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
    pauseMs: Number(process.env.DUKASCOPY_DATAFEED_PAUSE_MS || 12_000),
  };
}

/** Prices in the datafeed are integers in points of this size. */
export function pointScale(symbol: string): number {
  const upper = symbol.toUpperCase();
  if (upper.endsWith("JPY") || upper.startsWith("XAU") || upper.startsWith("XAG")) return 1_000;
  return 100_000;
}

export function dayFilePath(symbol: string, day: number): string {
  const date = new Date(day);
  // The datafeed's month folders are zero-based.
  return [
    symbol.toUpperCase(),
    date.getUTCFullYear(),
    String(date.getUTCMonth()).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
    "BID_candles_min_1.bi5",
  ].join("/");
}

/** Decode a day's records: big-endian int32 seconds, open, close, low, high, float32 volume. */
export function decodeDayCandles(buffer: Buffer, day: number, scale: number): DatafeedCandle[] {
  const digits = Math.round(Math.log10(scale));
  const price = (offset: number) => Number((buffer.readInt32BE(offset) / scale).toFixed(digits));
  const candles: DatafeedCandle[] = [];
  for (let offset = 0; offset + RECORD_BYTES <= buffer.length; offset += RECORD_BYTES) {
    candles.push({
      timestamp: day + buffer.readInt32BE(offset) * 1000,
      open: price(offset + 4),
      close: price(offset + 8),
      low: price(offset + 12),
      high: price(offset + 16),
      volume: Number(buffer.readFloatBE(offset + 20).toFixed(4)),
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
  for (let day = Math.floor(from / DAY_MS) * DAY_MS; day < end; day += DAY_MS) {
    const filePath = dayFilePath(symbol, day);
    let buffer: Buffer | null = null;
    for (let attempt = 1; ; attempt += 1) {
      try {
        buffer = await fetchDay(config, filePath);
        break;
      } catch (error) {
        if (attempt >= 6) throw error;
        log(`  ${filePath}: ${(error as Error).message}; retrying in ${attempt} min.`);
        await wait(attempt * 60_000);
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
