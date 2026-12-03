import { afterEach, describe, expect, it } from "vitest";
import { calculateChartPoints, calculateIndicators, getTechnicalAnalysisChart, getTechnicalAnalysisSnapshot, recordMarketBatch, resetMarketFeedForTests, validateMarketBatch } from "./mt4-bridge";

afterEach(() => resetMarketFeedForTests());

const sourceTime = 1_700_000_000;
const receivedAt = sourceTime * 1000;
function bars(period: number, trend: 1 | -1 = 1) {
  return Array.from({ length: 100 }, (_, index) => {
    const close = 100 + trend * index * 0.1;
    return { time: sourceTime - (100 - index) * period, open: close - trend * 0.02, high: close + 0.05, low: close - 0.05, close };
  });
}
function batch(m15 = bars(900), h1 = bars(3600)) {
  return validateMarketBatch({
    source: "MT4_DEMO", sourceTime,
    quotes: [{ symbol: "XAUUSD", brokerSymbol: "XAUUSDm", bid: 109.99, ask: 110, tickSize: 0.01, digits: 2 }],
    candles: [
      { symbol: "XAUUSD", brokerSymbol: "XAUUSDm", timeframe: "M15", bars: m15 },
      { symbol: "XAUUSD", brokerSymbol: "XAUUSDm", timeframe: "H1", bars: h1 },
    ],
  });
}

describe("deterministic technical analysis", () => {
  it("validates chronological OHLC bars and rejects malformed or incomplete candle payloads", () => {
    const valid = batch()!;
    expect(valid.candles).toHaveLength(2);
    expect(validateMarketBatch({ ...valid, candles: [{ ...valid.candles[0], bars: [{ ...valid.candles[0].bars[0], high: 1 }] }] })).toBeNull();
    expect(validateMarketBatch({ ...valid, candles: [{ ...valid.candles[0], bars: [valid.candles[0].bars[0], valid.candles[0].bars[0]] }] })).toBeNull();
    expect(validateMarketBatch({ ...valid, sourceTime: undefined })).toBeNull();
  });

  it("calculates RSI, MACD and ATR and outputs only an unsubmitted, bounded plan when M15 and H1 align", () => {
    const indicator = calculateIndicators(bars(900));
    expect(indicator).not.toBeNull();
    expect(indicator!.rsi14).toBeGreaterThan(50);
    expect(indicator!.macd).toBeGreaterThan(indicator!.macdSignal);
    expect(indicator!.atr14).toBeGreaterThan(0);
    recordMarketBatch(batch()!, receivedAt);
    const card = getTechnicalAnalysisSnapshot(receivedAt + 1000).cards.find(item => item.symbol === "XAUUSD")!;
    expect(card.status).toBe("buy");
    expect(card.plan).toMatchObject({ mode: "manual_plan", status: "proposed_unsubmitted", side: "buy", riskPerIdeaPct: 0.5, dailyRiskCapPct: 1, stopMethod: "1.5x_ATR14_M15", targetMethod: "2R" });
    expect(card.plan!.stop).toBeLessThan(card.plan!.entryReference);
    expect(card.plan!.target).toBeGreaterThan(card.plan!.entryReference);
    expect(card.plan!.rewardRisk).toBeGreaterThanOrEqual(2);
    expect(card.plan!.expiresAtSourceTime).toBe(sourceTime + 900);
  });

  it("waits when frames disagree or source timestamps stop advancing", () => {
    recordMarketBatch(batch(bars(900), bars(3600, -1))!, receivedAt);
    expect(getTechnicalAnalysisSnapshot(receivedAt + 1000).cards.find(item => item.symbol === "XAUUSD")?.status).toBe("wait");
    resetMarketFeedForTests();
    const sameTimestamp = batch()!;
    recordMarketBatch(sameTimestamp, receivedAt);
    recordMarketBatch(sameTimestamp, receivedAt + 20_000);
    recordMarketBatch(sameTimestamp, receivedAt + 40_000);
    const snapshot = getTechnicalAnalysisSnapshot(receivedAt + 61_000);
    expect(snapshot.analysisFresh).toBe(false);
    expect(snapshot.cards.find(item => item.symbol === "XAUUSD")?.status).toBe("wait");
  });

  it("does not expose a manual plan at or after its M15 expiry time", () => {
    const updatedSourceTime = sourceTime + 900;
    const expiredBatch = validateMarketBatch({
      source: "MT4_DEMO", sourceTime: updatedSourceTime,
      quotes: [{ symbol: "XAUUSD", brokerSymbol: "XAUUSDm", bid: 109.99, ask: 110, tickSize: 0.01 }],
      candles: [{ symbol: "XAUUSD", brokerSymbol: "XAUUSDm", timeframe: "M15", bars: bars(900) }, { symbol: "XAUUSD", brokerSymbol: "XAUUSDm", timeframe: "H1", bars: bars(3600) }],
    })!;
    recordMarketBatch(expiredBatch, receivedAt + 1000);
    const card = getTechnicalAnalysisSnapshot(receivedAt + 2000).cards.find(item => item.symbol === "XAUUSD")!;
    expect(card.status).toBe("wait");
    expect(card.plan).toBeUndefined();
    expect(card.reason).toContain("انتهت صلاحية الفكرة");
  });

  it("uses full Stochastic 14,3,3 warm-up and keeps descriptive indicators outside plan eligibility", () => {
    const points = calculateChartPoints(bars(900));
    expect(points[13].stochasticK).toBeNull();
    expect(points[15].stochasticK).not.toBeNull();
    expect(points[16].stochasticD).toBeNull();
    expect(points[17].stochasticD).not.toBeNull();
    const flatTail = (period: number) => bars(period).map((bar, index) => { const close = 108.5; return index < 86 ? bar : { ...bar, open: close, high: close, low: close, close }; });
    const m15 = flatTail(900); const h1 = flatTail(3600);
    expect(calculateIndicators(m15)?.stochasticK).toBeNull();
    recordMarketBatch(batch(m15, h1)!, receivedAt);
    const card = getTechnicalAnalysisSnapshot(receivedAt + 1000).cards.find(item => item.symbol === "XAUUSD")!;
    expect(card.m15?.stochasticK).toBeNull();
    expect(card.h1?.stochasticD).toBeNull();
    expect(card.reason).not.toContain("تعذر حساب RSI/MACD/ATR");
  });

  it("hides chart bars whose last completed candle is stale for the requested timeframe", () => {
    const oldCandles = batch()!.candles;
    const staleSourceTime = sourceTime + 3 * 900;
    const stale = validateMarketBatch({ source: "MT4_DEMO", sourceTime: staleSourceTime, quotes: [{ symbol: "XAUUSD", brokerSymbol: "XAUUSDm", bid: 109.99, ask: 110, tickSize: 0.01 }], candles: oldCandles })!;
    recordMarketBatch(stale, receivedAt);
    const chart = getTechnicalAnalysisChart("XAUUSD", "M15", receivedAt + 1000);
    expect(chart.bars).toHaveLength(0);
    expect(chart.reason).toContain("قديمة");
  });
});
