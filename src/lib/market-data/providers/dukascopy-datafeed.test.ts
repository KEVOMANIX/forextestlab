import { describe, expect, it } from "vitest";

import { dayFilePath, decodeDayCandles, pointScale } from "./dukascopy-datafeed";

describe("dukascopy datafeed", () => {
  it("uses zero-based month folders", () => {
    expect(dayFilePath("eurusd", Date.UTC(2026, 11, 14))).toBe("EURUSD/2026/11/14/BID_candles_min_1.bi5");
    expect(dayFilePath("USDJPY", Date.UTC(2026, 0, 5))).toBe("USDJPY/2026/00/05/BID_candles_min_1.bi5");
  });

  it("uses measured point sizes and the dollar-index folder", () => {
    expect(pointScale("EURUSD")).toBe(100_000);
    expect(pointScale("GBPJPY")).toBe(1_000);
    expect(pointScale("XAUUSD")).toBe(1_000);
    expect(pointScale("BTCUSD")).toBe(10);
    expect(dayFilePath("DXY", Date.UTC(2026, 10, 19))).toBe("DOLLARIDXUSD/2026/10/19/BID_candles_min_1.bi5");
  });

  it("decodes big-endian minute records", () => {
    const day = Date.UTC(2026, 11, 14);
    const buffer = Buffer.alloc(72);
    const write = (at: number, seconds: number, prices: number[], volume: number) => {
      buffer.writeInt32BE(seconds, at);
      prices.forEach((value, index) => buffer.writeInt32BE(value, at + 4 + index * 4));
      buffer.writeFloatBE(volume, at + 20);
    };
    write(0, 0, [117_301, 117_305, 117_299, 117_310], 12.5);
    write(24, 60, [117_305, 117_302, 117_300, 117_306], 3.25);
    write(48, 120, [117_302, 117_302, 117_302, 117_302], 0);
    expect(decodeDayCandles(buffer, day, 100_000)).toEqual([
      { timestamp: day, open: 1.17301, close: 1.17305, low: 1.17299, high: 1.1731, volume: 12.5 },
      { timestamp: day + 60_000, open: 1.17305, close: 1.17302, low: 1.173, high: 1.17306, volume: 3.25 },
    ]);
  });
});
