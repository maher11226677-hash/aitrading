import { afterEach, describe, expect, it } from "vitest";
import { allowBridgeRequest, analyzePriceStructure, assessCandleQuality, getMarketSnapshot, getTechnicalAnalysisSnapshot, isBridgeAuthorizationValid, recordMarketBatch, recordQuoteBatch, resetMarketFeedForTests, validateQuoteBatch, type Candle, type CandleSeries } from "./mt4-bridge";

afterEach(() => resetMarketFeedForTests());
const validBatch = { source: "MT4_DEMO", quotes: [{ symbol: "XAUUSD", brokerSymbol: "XAUUSDm", bid: 2300.1, ask: 2300.4 }, { symbol: "EURUSD", brokerSymbol: "EURUSD", bid: 1.08, ask: 1.0802 }] };
const makeBars = (count: number, intervalSeconds = 900, startTime = 1_000_000): Candle[] => Array.from({ length: count }, (_, index) => ({ time: startTime + index * intervalSeconds, open: 2300, high: 2302, low: 2298, close: 2301 }));
const makeSeries = (timeframe: "M15" | "H1" = "M15", bars = makeBars(60, timeframe === "M15" ? 900 : 3600)): CandleSeries => ({ symbol: "XAUUSD", brokerSymbol: "XAUUSDm", timeframe, bars });

describe("read-only MT4 bridge validation", () => {
  it("authenticates only an exact bearer token of at least 32 characters", () => {
    const token = "a".repeat(48);
    expect(isBridgeAuthorizationValid(`Bearer ${token}`, token)).toBe(true);
    expect(isBridgeAuthorizationValid(`Bearer ${token}x`, token)).toBe(false);
    expect(isBridgeAuthorizationValid(token, token)).toBe(false);
    expect(isBridgeAuthorizationValid(`Bearer ${token}`, "short")).toBe(false);
  });
  it("accepts a bounded demo quote batch with normalized display symbols", () => {
    expect(validateQuoteBatch(validBatch)).toEqual([
      { symbol: "XAUUSD", brokerSymbol: "XAUUSDm", bid: 2300.1, ask: 2300.4 },
      { symbol: "EURUSD", brokerSymbol: "EURUSD", bid: 1.08, ask: 1.0802 },
    ]);
  });
  it.each([
    { ...validBatch, source: "LIVE_ACCOUNT" },
    { source: "MT4_DEMO", quotes: [{ symbol: "UNKNOWN", brokerSymbol: "UNKNOWN", bid: 1, ask: 2 }] },
    { source: "MT4_DEMO", quotes: [{ symbol: "EURUSD", brokerSymbol: "EURUSD", bid: 2, ask: 1 }] },
    { source: "MT4_DEMO", quotes: [{ symbol: "EURUSD", brokerSymbol: "EURUSD;DROP", bid: 1, ask: 2 }] },
    { source: "MT4_DEMO", quotes: [validBatch.quotes[0], validBatch.quotes[0]] },
    { source: "MT4_DEMO", quotes: [{ symbol: "EURUSD", brokerSymbol: "EURUSD", bid: Infinity, ask: 2 }] },
    { source: "MT4_DEMO", quotes: [] },
  ])("rejects malformed, unknown, duplicate, or non-demo batch: %o", batch => {
    expect(validateQuoteBatch(batch)).toBeNull();
  });
  it("labels data stale after 30 seconds and never claims a connection without a batch", () => {
    expect(getMarketSnapshot(10_000)).toMatchObject({ connected: false, receivedAt: null, quotes: [] });
    const quotes = validateQuoteBatch(validBatch)!;
    recordQuoteBatch(quotes, 100_000);
    expect(getMarketSnapshot(130_000).connected).toBe(true);
    expect(getMarketSnapshot(130_001)).toMatchObject({ connected: false, quotes: [{ stale: true }, { stale: true }] });
  });
  it("limits a client to 30 requests per minute", () => {
    for (let i = 0; i < 30; i++) expect(allowBridgeRequest("127.0.0.1", 10_000)).toBe(true);
    expect(allowBridgeRequest("127.0.0.1", 10_001)).toBe(false);
    expect(allowBridgeRequest("127.0.0.1", 70_001)).toBe(true);
  });
});

describe("descriptive candle quality report", () => {
  it("reports missing series without claiming quality metrics", () => {
    expect(assessCandleQuality(undefined, 1_100_000)).toMatchObject({ timeframe: "M15", available: false, barCount: 0, minimumRequired: 60, enoughBars: false, chronological: null, duplicateTimestamps: null, ohlcConsistent: null, longIntervals: null, ageSeconds: null, freshByAnalysisWindow: null });
  });
  it("checks the 60-candle analysis minimum without changing the data", () => {
    expect(assessCandleQuality(makeSeries("M15", makeBars(59)), null)).toMatchObject({ available: true, barCount: 59, minimumRequired: 60, enoughBars: false });
    expect(assessCandleQuality(makeSeries("H1", makeBars(60, 3600)), null)).toMatchObject({ timeframe: "H1", available: true, barCount: 60, enoughBars: true });
  });
  it("detects out-of-order bars and duplicate timestamps", () => {
    const bars = makeBars(3);
    bars[1] = { ...bars[0] };
    bars[2] = { ...bars[0], time: bars[0].time - 10 };
    expect(assessCandleQuality(makeSeries("M15", bars), null)).toMatchObject({ chronological: false, duplicateTimestamps: 1 });
  });
  it("reports inconsistent OHLC values", () => {
    const bars = makeBars(2);
    bars[1] = { ...bars[1], high: 2300, low: 2303 };
    expect(assessCandleQuality(makeSeries("M15", bars), null).ohlcConsistent).toBe(false);
  });
  it("counts intervals longer than the timeframe without labeling them missing candles", () => {
    const bars = makeBars(3);
    bars[2] = { ...bars[2], time: bars[1].time + 1800 };
    expect(assessCandleQuality(makeSeries("M15", bars), null)).toMatchObject({ longIntervals: 1, chronological: true });
  });
  it("compares the last estimated bar close against source time and timeframe freshness window", () => {
    const series = makeSeries();
    const lastClose = series.bars.at(-1)!.time + 900;
    expect(assessCandleQuality(series, lastClose + 1800)).toMatchObject({ ageSeconds: 1800, freshByAnalysisWindow: true });
    expect(assessCandleQuality(series, lastClose + 1801)).toMatchObject({ ageSeconds: 1801, freshByAnalysisWindow: false });
    expect(assessCandleQuality(series, lastClose - 1)).toMatchObject({ ageSeconds: -1, freshByAnalysisWindow: false });
    expect(assessCandleQuality(series, null).ageSeconds).toBeNull();
  });
  it("exposes only XAUUSD M15 and H1 quality in the analysis snapshot", () => {
    const sourceTime = makeBars(60).at(-1)!.time + 900;
    recordMarketBatch({ quotes: [{ symbol: "XAUUSD", brokerSymbol: "XAUUSDm", bid: 2300, ask: 2300.2 }], candles: [makeSeries(), makeSeries("H1", makeBars(60, 3600))], sourceTime }, sourceTime * 1000);
    expect(getTechnicalAnalysisSnapshot(sourceTime * 1000).candleQuality.map(report => report.timeframe)).toEqual(["M15", "H1"]);
    expect(getTechnicalAnalysisSnapshot(sourceTime * 1000).candleQuality.every(report => report.available && report.barCount === 60)).toBe(true);
  });
  it("withholds price-structure zones when bars are insufficient or not fresh", () => {
    const short = makeSeries("M15", makeBars(59));
    expect(analyzePriceStructure(short, short.bars.at(-1)!.time + 900).available).toBe(false);
    const series = makeSeries();
    expect(analyzePriceStructure(series, series.bars.at(-1)!.time + 900 + 1801).available).toBe(false);
  });
  it("produces a provisional swing-structure description and zones from fresh valid bars", () => {
    const bars = makeBars(100);
    bars.forEach((bar, index) => {
      const base = 2300 + index * 0.1;
      const wave = Math.sin(index * Math.PI / 4) * 2;
      bars[index] = { ...bar, open: base, close: base, high: base + 3 + wave, low: base - 3 + wave };
    });
    const series = makeSeries("M15", bars);
    const report = analyzePriceStructure(series, bars.at(-1)!.time + 900 + 30);
    expect(report).toMatchObject({ available: true, sourceStatus: "single_demo_source", barsAnalyzed: 100, structure: "higher_highs_higher_lows" });
    expect(report.resistance.length).toBeGreaterThan(0);
    expect(report.support.length).toBeGreaterThan(0);
    expect(report.recentSwingHigh).not.toBeNull();
    expect(report.recentSwingLow).not.toBeNull();
  });
});
