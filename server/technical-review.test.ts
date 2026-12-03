import { describe, expect, it } from "vitest";
import type { TechnicalAnalysisSnapshot } from "./mt4-bridge";
import { buildTechnicalReviewPayload } from "./technical-review";

function baseSnapshot(overrides: Partial<TechnicalAnalysisSnapshot> = {}): TechnicalAnalysisSnapshot {
  return {
    connected: true,
    analysisFresh: true,
    source: "MT4_DEMO_EA",
    receivedAt: 1_797_000_000_123,
    sourceTime: 1_797_000_000,
    sourceAgeMs: 12,
    cards: [],
    candleQuality: [{ timeframe: "M15", available: true, barCount: 100, minimumRequired: 60, enoughBars: true, chronological: true, duplicateTimestamps: 0, ohlcConsistent: true, longIntervals: 1, latestBarCloseTime: 1_797_000_000, ageSeconds: 0, freshByAnalysisWindow: true }],
    priceStructure: [{ timeframe: "M15", available: true, reason: "وصف", sourceStatus: "single_demo_source", barsAnalyzed: 100, lastClose: 3000, structure: "mixed", resistance: [{ low: 3001, high: 3002, pivotCount: 2 }], support: [], recentSwingHigh: 3002, recentSwingLow: 2998 }],
    ...overrides,
  };
}

describe("technical report snapshots", () => {
  it("records only XAUUSD evidence fields and known limitations, not decision cards or plans", () => {
    const payload = buildTechnicalReviewPayload(baseSnapshot());
    expect(payload).toMatchObject({
      schemaVersion: 1,
      symbol: "XAUUSD",
      source: "MT4_DEMO_EA",
      sourceStatus: "connected_fresh",
      sourceTime: 1_797_000_000,
      receivedAt: 1_797_000_000_123,
      analysisFresh: true,
      reviewOnly: true,
    });
    expect(payload.candleQuality[0].barCount).toBe(100);
    expect(payload.priceStructure[0].resistance).toEqual([{ low: 3001, high: 3002, pivotCount: 2 }]);
    expect(payload.limits.join(" ")).toMatch(/مصدر السعر MT4 Demo EA واحد/);
    expect(payload).not.toHaveProperty("cards");
    expect(payload).not.toHaveProperty("plan");
    expect(payload).not.toHaveProperty("status");
    expect(payload).not.toHaveProperty("signal");
  });

  it("retains unavailable times and reports instead of synthesizing values", () => {
    const missingQuality = { timeframe: "H1" as const, available: false, barCount: 0, minimumRequired: 60, enoughBars: false, chronological: null, duplicateTimestamps: null, ohlcConsistent: null, longIntervals: null, latestBarCloseTime: null, ageSeconds: null, freshByAnalysisWindow: null };
    const unavailableStructure = { timeframe: "H1" as const, available: false, reason: "لا توجد شموع", sourceStatus: "single_demo_source" as const, barsAnalyzed: 0, lastClose: null, structure: null, resistance: [], support: [], recentSwingHigh: null, recentSwingLow: null };
    const payload = buildTechnicalReviewPayload(baseSnapshot({
      connected: false,
      analysisFresh: false,
      receivedAt: null,
      sourceTime: null,
      sourceAgeMs: null,
      candleQuality: [missingQuality],
      priceStructure: [unavailableStructure],
    }));
    expect(payload.sourceStatus).toBe("disconnected_or_stale");
    expect(payload.sourceTime).toBeNull();
    expect(payload.receivedAt).toBeNull();
    expect(payload.candleQuality[0].available).toBe(false);
    expect(payload.candleQuality[0].ageSeconds).toBeNull();
    expect(payload.priceStructure[0].lastClose).toBeNull();
    expect(payload.priceStructure[0].resistance).toEqual([]);
  });

  it("distinguishes a connected feed whose market-source time is stale", () => {
    const payload = buildTechnicalReviewPayload(baseSnapshot({ analysisFresh: false }));
    expect(payload.sourceStatus).toBe("connected_source_stale");
  });
});
