import { createHash, timingSafeEqual } from "node:crypto";

export const BRIDGE_STALE_AFTER_MS = 30_000;
export const ANALYSIS_STALE_AFTER_MS = 60_000;
export const MAX_CANDLES_PER_SERIES = 100;
export const MIN_ANALYSIS_CANDLES = 60;
export const CANONICAL_SYMBOLS = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF"] as const;
export const TIMEFRAMES = ["M15", "H1"] as const;
export type CanonicalSymbol = (typeof CANONICAL_SYMBOLS)[number];
export type Timeframe = (typeof TIMEFRAMES)[number];
export type IncomingQuote = { symbol: CanonicalSymbol; brokerSymbol: string; bid: number; ask: number; tickSize?: number; digits?: number };
export type Candle = { time: number; open: number; high: number; low: number; close: number };
export type CandleSeries = { symbol: CanonicalSymbol; brokerSymbol: string; timeframe: Timeframe; bars: Candle[] };
export type IncomingMarketBatch = { quotes: IncomingQuote[]; candles: CandleSeries[]; sourceTime?: number };
export type MarketQuote = IncomingQuote & { receivedAt: number; stale: boolean };
export type MarketSnapshot = { connected: boolean; receivedAt: number | null; source: "MT4_DEMO_EA"; quotes: MarketQuote[] };
export type IndicatorSet = { rsi14: number; macd: number; macdSignal: number; atr14: number; ema20: number | null; ema50: number | null; bbUpper: number | null; bbMiddle: number | null; bbLower: number | null; stochasticK: number | null; stochasticD: number | null; adx14: number | null; plusDi14: number | null; minusDi14: number | null };
export type TechnicalChartPoint = Candle & { ema20: number | null; ema50: number | null; bbUpper: number | null; bbMiddle: number | null; bbLower: number | null; stochasticK: number | null; stochasticD: number | null; adx14: number | null; plusDi14: number | null; minusDi14: number | null };
export type TechnicalChartSnapshot = { symbol: CanonicalSymbol; timeframe: Timeframe; connected: boolean; analysisFresh: boolean; receivedAt: number | null; sourceTime: number | null; reason: string | null; bars: TechnicalChartPoint[] };
export type CandleQualityReport = { timeframe: Timeframe; available: boolean; barCount: number; minimumRequired: number; enoughBars: boolean; chronological: boolean | null; duplicateTimestamps: number | null; ohlcConsistent: boolean | null; longIntervals: number | null; latestBarCloseTime: number | null; ageSeconds: number | null; freshByAnalysisWindow: boolean | null };
export type PriceZone = { low: number; high: number; pivotCount: number };
export type PriceStructureReport = { timeframe: Timeframe; available: boolean; reason: string; sourceStatus: "single_demo_source"; barsAnalyzed: number; lastClose: number | null; structure: "higher_highs_higher_lows" | "lower_highs_lower_lows" | "mixed" | "insufficient_swings" | null; resistance: PriceZone[]; support: PriceZone[]; recentSwingHigh: number | null; recentSwingLow: number | null };
export type ManualPlan = { mode: "manual_plan"; status: "proposed_unsubmitted"; side: "buy" | "sell"; entryReference: number; stop: number; target: number; rewardRisk: number; riskPerIdeaPct: 0.5; dailyRiskCapPct: 1; stopMethod: "1.5x_ATR14_M15"; targetMethod: "2R"; expiresAtSourceTime: number; note: string };
export type AnalysisCard = { symbol: CanonicalSymbol; timeframe: "M15+H1"; status: "buy" | "sell" | "wait"; reason: string; source: "MT4_DEMO_EA"; receivedAt: number | null; sourceTime: number | null; quote: { bid: number; ask: number; tickSize: number } | null; m15: IndicatorSet | null; h1: IndicatorSet | null; plan?: ManualPlan };
export type TechnicalAnalysisSnapshot = { connected: boolean; analysisFresh: boolean; source: "MT4_DEMO_EA"; receivedAt: number | null; sourceTime: number | null; sourceAgeMs: number | null; cards: AnalysisCard[]; candleQuality: CandleQualityReport[]; priceStructure: PriceStructureReport[] };

type StoredBatch = { receivedAt: number; sourceTime?: number; sourceAdvancedAt: number; quotes: IncomingQuote[]; candles: CandleSeries[] };
let latestBatch: StoredBatch | null = null;
const requestsByIp = new Map<string, { count: number; resetAt: number }>();
const timeframeSeconds: Record<Timeframe, number> = { M15: 900, H1: 3600 };

export function isConfiguredBridgeToken(secret = process.env.MT4_BRIDGE_TOKEN): secret is string {
  return typeof secret === "string" && secret.length >= 32 && secret.length <= 256;
}
export function isBridgeAuthorizationValid(header: string | undefined, secret = process.env.MT4_BRIDGE_TOKEN): boolean {
  if (!isConfiguredBridgeToken(secret) || !header?.startsWith("Bearer ")) return false;
  const received = header.slice(7);
  if (received.length < 32 || received.length > 256) return false;
  const expectedHash = createHash("sha256").update(secret, "utf8").digest();
  const receivedHash = createHash("sha256").update(received, "utf8").digest();
  return timingSafeEqual(expectedHash, receivedHash);
}
export function allowBridgeRequest(ip: string, now = Date.now()): boolean {
  for (const [key, value] of requestsByIp) if (value.resetAt <= now) requestsByIp.delete(key);
  if (requestsByIp.size > 2000) return false;
  const bucket = requestsByIp.get(ip);
  if (!bucket) { requestsByIp.set(ip, { count: 1, resetAt: now + 60_000 }); return true; }
  if (bucket.count >= 30) return false;
  bucket.count += 1;
  return true;
}
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value && typeof value === "object" && !Array.isArray(value)); }

export function validateMarketBatch(value: unknown): IncomingMarketBatch | null {
  if (!isRecord(value) || value.source !== "MT4_DEMO" || !Array.isArray(value.quotes) || value.quotes.length < 1 || value.quotes.length > CANONICAL_SYMBOLS.length) return null;
  const allowed = new Set<string>(CANONICAL_SYMBOLS);
  const seenQuotes = new Set<string>();
  const quotes: IncomingQuote[] = [];
  for (const raw of value.quotes) {
    if (!isRecord(raw) || typeof raw.symbol !== "string" || !allowed.has(raw.symbol) || seenQuotes.has(raw.symbol)) return null;
    if (typeof raw.brokerSymbol !== "string" || !/^[A-Za-z0-9_.-]{1,32}$/.test(raw.brokerSymbol)) return null;
    if (typeof raw.bid !== "number" || typeof raw.ask !== "number" || !Number.isFinite(raw.bid) || !Number.isFinite(raw.ask) || raw.bid <= 0 || raw.ask < raw.bid || raw.ask > 1_000_000_000) return null;
    if (raw.tickSize !== undefined && (typeof raw.tickSize !== "number" || !Number.isFinite(raw.tickSize) || raw.tickSize <= 0 || raw.tickSize > 1_000_000)) return null;
    if (raw.digits !== undefined && (!Number.isInteger(raw.digits) || (raw.digits as number) < 0 || (raw.digits as number) > 8)) return null;
    seenQuotes.add(raw.symbol);
    quotes.push({ symbol: raw.symbol as CanonicalSymbol, brokerSymbol: raw.brokerSymbol, bid: raw.bid, ask: raw.ask, ...(typeof raw.tickSize === "number" ? { tickSize: raw.tickSize } : {}), ...(typeof raw.digits === "number" ? { digits: raw.digits } : {}) });
  }
  const candlesRaw = value.candles === undefined ? [] : value.candles;
  if (!Array.isArray(candlesRaw) || candlesRaw.length > CANONICAL_SYMBOLS.length * TIMEFRAMES.length) return null;
  const sourceTime = value.sourceTime;
  if (candlesRaw.length && (!Number.isSafeInteger(sourceTime) || (sourceTime as number) <= 0)) return null;
  if (sourceTime !== undefined && (!Number.isSafeInteger(sourceTime) || (sourceTime as number) <= 0)) return null;
  const seenSeries = new Set<string>();
  const candles: CandleSeries[] = [];
  let totalBars = 0;
  for (const raw of candlesRaw) {
    if (!isRecord(raw) || typeof raw.symbol !== "string" || !allowed.has(raw.symbol) || typeof raw.brokerSymbol !== "string" || !/^[A-Za-z0-9_.-]{1,32}$/.test(raw.brokerSymbol) || (raw.timeframe !== "M15" && raw.timeframe !== "H1") || !Array.isArray(raw.bars) || raw.bars.length < 1 || raw.bars.length > MAX_CANDLES_PER_SERIES) return null;
    const key = `${raw.symbol}:${raw.timeframe}`;
    if (seenSeries.has(key)) return null;
    seenSeries.add(key);
    const bars: Candle[] = [];
    let previousTime = 0;
    for (const item of raw.bars) {
      if (!isRecord(item) || !Number.isSafeInteger(item.time) || (item.time as number) <= previousTime) return null;
      const { open, high, low, close } = item;
      if (![open, high, low, close].every(number => typeof number === "number" && Number.isFinite(number) && number > 0 && number <= 1_000_000_000)) return null;
      if ((high as number) < Math.max(open as number, close as number) || (low as number) > Math.min(open as number, close as number) || (high as number) < (low as number)) return null;
      previousTime = item.time as number;
      totalBars += 1;
      bars.push({ time: previousTime, open: open as number, high: high as number, low: low as number, close: close as number });
    }
    if (totalBars > CANONICAL_SYMBOLS.length * TIMEFRAMES.length * MAX_CANDLES_PER_SERIES) return null;
    candles.push({ symbol: raw.symbol as CanonicalSymbol, brokerSymbol: raw.brokerSymbol, timeframe: raw.timeframe, bars });
  }
  return { quotes, candles, ...(typeof sourceTime === "number" ? { sourceTime } : {}) };
}
// Compatibility for quote-only callers. Production ingestion uses validateMarketBatch.
export function validateQuoteBatch(value: unknown): IncomingQuote[] | null { return validateMarketBatch(value)?.quotes ?? null; }

export function recordMarketBatch(batch: IncomingMarketBatch, receivedAt = Date.now()) {
  const sourceAdvancedAt = batch.sourceTime === undefined
    ? receivedAt
    : latestBatch?.sourceTime !== undefined && batch.sourceTime <= latestBatch.sourceTime
      ? latestBatch.sourceAdvancedAt
      : receivedAt;
  latestBatch = { receivedAt, sourceTime: batch.sourceTime, sourceAdvancedAt, quotes: batch.quotes, candles: batch.candles };
}
export function recordQuoteBatch(quotes: IncomingQuote[], receivedAt = Date.now()) { recordMarketBatch({ quotes, candles: [] }, receivedAt); }
export function getMarketSnapshot(now = Date.now()): MarketSnapshot {
  if (!latestBatch) return { connected: false, receivedAt: null, source: "MT4_DEMO_EA", quotes: [] };
  const age = now - latestBatch.receivedAt;
  const connected = age >= 0 && age <= BRIDGE_STALE_AFTER_MS;
  return { connected, receivedAt: latestBatch.receivedAt, source: "MT4_DEMO_EA", quotes: latestBatch.quotes.map(quote => ({ ...quote, receivedAt: latestBatch!.receivedAt, stale: !connected })) };
}

/** Long intervals are reported, not labeled as missing bars because the broker's session calendar is unknown. */
export function assessCandleQuality(series: CandleSeries | undefined, sourceTime: number | null): CandleQualityReport {
  const timeframe = series?.timeframe ?? "M15";
  const intervalSeconds = timeframeSeconds[timeframe];
  const bars = series?.bars ?? [];
  if (!series) return { timeframe, available: false, barCount: 0, minimumRequired: MIN_ANALYSIS_CANDLES, enoughBars: false, chronological: null, duplicateTimestamps: null, ohlcConsistent: null, longIntervals: null, latestBarCloseTime: null, ageSeconds: null, freshByAnalysisWindow: null };
  let duplicateTimestamps = 0;
  let chronological = true;
  let longIntervals = 0;
  let ohlcConsistent = true;
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    if (i > 0) {
      const delta = bar.time - bars[i - 1].time;
      if (delta === 0) duplicateTimestamps++;
      if (delta <= 0) chronological = false;
      if (delta > intervalSeconds) longIntervals++;
    }
    if (![bar.time, bar.open, bar.high, bar.low, bar.close].every(Number.isFinite) || bar.time <= 0 || bar.open <= 0 || bar.high <= 0 || bar.low <= 0 || bar.close <= 0 || bar.high < Math.max(bar.open, bar.close) || bar.low > Math.min(bar.open, bar.close) || bar.high < bar.low) ohlcConsistent = false;
  }
  const latestBarCloseTime = bars.length ? bars[bars.length - 1].time + intervalSeconds : null;
  const ageSeconds = latestBarCloseTime !== null && sourceTime !== null ? sourceTime - latestBarCloseTime : null;
  return { timeframe, available: true, barCount: bars.length, minimumRequired: MIN_ANALYSIS_CANDLES, enoughBars: bars.length >= MIN_ANALYSIS_CANDLES, chronological, duplicateTimestamps, ohlcConsistent, longIntervals, latestBarCloseTime, ageSeconds, freshByAnalysisWindow: ageSeconds === null ? null : ageSeconds >= 0 && ageSeconds <= intervalSeconds * 2 };
}

/** Descriptive swing structure only; withheld unless the series passes QA and freshness checks. */
export function analyzePriceStructure(series: CandleSeries | undefined, sourceTime: number | null): PriceStructureReport {
  const timeframe = series?.timeframe ?? "M15";
  const unavailable = (reason: string): PriceStructureReport => ({ timeframe, available: false, reason, sourceStatus: "single_demo_source", barsAnalyzed: series?.bars.length ?? 0, lastClose: null, structure: null, resistance: [], support: [], recentSwingHigh: null, recentSwingLow: null });
  const quality = assessCandleQuality(series, sourceTime);
  if (!series || !quality.enoughBars) return unavailable(`يتطلب التحليل ${MIN_ANALYSIS_CANDLES} شمعة مكتملة على ${timeframe}.`);
  if (!quality.chronological || quality.duplicateTimestamps !== 0 || !quality.ohlcConsistent) return unavailable("تعذر التحليل: ترتيب الشموع أو تكرارها أو اتساق OHLC غير سليم.");
  if (quality.freshByAnalysisWindow !== true) return unavailable("تعذر التحليل: وقت الشموع غير متاح أو يتجاوز نافذة الحداثة.");
  const bars = series.bars;
  const pivots: Array<{ kind: "high" | "low"; price: number; index: number }> = [];
  const wing = 2;
  for (let index = wing; index < bars.length - wing; index++) {
    const window = bars.slice(index - wing, index + wing + 1);
    if (window.every((bar, offset) => offset === wing || bars[index].high > bar.high)) pivots.push({ kind: "high", price: bars[index].high, index });
    if (window.every((bar, offset) => offset === wing || bars[index].low < bar.low)) pivots.push({ kind: "low", price: bars[index].low, index });
  }
  const highs = pivots.filter(pivot => pivot.kind === "high").slice(-2);
  const lows = pivots.filter(pivot => pivot.kind === "low").slice(-2);
  let structure: PriceStructureReport["structure"] = "insufficient_swings";
  if (highs.length === 2 && lows.length === 2) {
    const higherHighs = highs[1].price > highs[0].price;
    const higherLows = lows[1].price > lows[0].price;
    const lowerHighs = highs[1].price < highs[0].price;
    const lowerLows = lows[1].price < lows[0].price;
    structure = higherHighs && higherLows ? "higher_highs_higher_lows" : lowerHighs && lowerLows ? "lower_highs_lower_lows" : "mixed";
  }
  const lastClose = bars.at(-1)!.close;
  const ranges = bars.slice(-14).map(bar => bar.high - bar.low).filter(Number.isFinite);
  const tolerance = Math.max((ranges.length ? ranges.reduce((sum, value) => sum + value, 0) / ranges.length : 0) * 0.35, lastClose * 0.0001);
  const makeZones = (kind: "high" | "low"): PriceZone[] => {
    const candidates = pivots.filter(pivot => pivot.kind === kind && (kind === "high" ? pivot.price >= lastClose : pivot.price <= lastClose)).slice(-12).sort((a, b) => a.price - b.price);
    const clusters: number[][] = [];
    for (const pivot of candidates) {
      const cluster = clusters.find(values => Math.abs(values.reduce((sum, value) => sum + value, 0) / values.length - pivot.price) <= tolerance);
      if (cluster) cluster.push(pivot.price); else clusters.push([pivot.price]);
    }
    return clusters.map(values => ({ low: Math.min(...values), high: Math.max(...values), pivotCount: values.length })).sort((a, b) => b.pivotCount - a.pivotCount || (kind === "high" ? a.low - b.low : b.high - a.high)).slice(0, 3);
  };
  return { timeframe, available: true, reason: "قمم وقيعان محلية مؤكدة على نافذة 5 شموع؛ المناطق تقريبية من تجمع نقاط الارتكاز وليست مستويات تنفيذ.", sourceStatus: "single_demo_source", barsAnalyzed: bars.length, lastClose, structure, resistance: makeZones("high"), support: makeZones("low"), recentSwingHigh: highs.at(-1)?.price ?? null, recentSwingLow: lows.at(-1)?.price ?? null };
}

function ema(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = Array(values.length).fill(null);
  if (values.length < period) return result;
  let current = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  result[period - 1] = current;
  const alpha = 2 / (period + 1);
  for (let i = period; i < values.length; i++) { current = values[i] * alpha + current * (1 - alpha); result[i] = current; }
  return result;
}
export function calculateChartPoints(bars: Candle[]): TechnicalChartPoint[] {
  const closes = bars.map(bar => bar.close);
  const ema20 = ema(closes, 20); const ema50 = ema(closes, 50);
  const bbMiddle: Array<number | null> = Array(bars.length).fill(null);
  const bbUpper: Array<number | null> = Array(bars.length).fill(null);
  const bbLower: Array<number | null> = Array(bars.length).fill(null);
  const rawStochasticK: Array<number | null> = Array(bars.length).fill(null);
  const stochasticK: Array<number | null> = Array(bars.length).fill(null);
  const stochasticD: Array<number | null> = Array(bars.length).fill(null);
  for (let i = 19; i < bars.length; i++) {
    const window = closes.slice(i - 19, i + 1);
    const mean = window.reduce((sum, value) => sum + value, 0) / 20;
    const variance = window.reduce((sum, value) => sum + (value - mean) ** 2, 0) / 20;
    const deviation = Math.sqrt(variance);
    bbMiddle[i] = mean; bbUpper[i] = mean + 2 * deviation; bbLower[i] = mean - 2 * deviation;
  }
  for (let i = 13; i < bars.length; i++) {
    const window = bars.slice(i - 13, i + 1);
    const highest = Math.max(...window.map(bar => bar.high)); const lowest = Math.min(...window.map(bar => bar.low));
    if (highest > lowest) rawStochasticK[i] = 100 * (bars[i].close - lowest) / (highest - lowest);
  }
  for (let i = 15; i < bars.length; i++) {
    const values = rawStochasticK.slice(i - 2, i + 1);
    if (values.every((value): value is number => value !== null)) stochasticK[i] = values.reduce((sum, value) => sum + value, 0) / 3;
  }
  for (let i = 17; i < bars.length; i++) {
    const values = stochasticK.slice(i - 2, i + 1);
    if (values.every((value): value is number => value !== null)) stochasticD[i] = values.reduce((sum, value) => sum + value, 0) / 3;
  }
  const period = 14;
  const tr = bars.map((bar, i) => i === 0 ? bar.high - bar.low : Math.max(bar.high - bar.low, Math.abs(bar.high - bars[i - 1].close), Math.abs(bar.low - bars[i - 1].close)));
  const plusDm = bars.map((bar, i) => { if (!i) return 0; const up = bar.high - bars[i - 1].high; const down = bars[i - 1].low - bar.low; return up > down && up > 0 ? up : 0; });
  const minusDm = bars.map((bar, i) => { if (!i) return 0; const up = bar.high - bars[i - 1].high; const down = bars[i - 1].low - bar.low; return down > up && down > 0 ? down : 0; });
  const plusDi14: Array<number | null> = Array(bars.length).fill(null); const minusDi14: Array<number | null> = Array(bars.length).fill(null); const dx: Array<number | null> = Array(bars.length).fill(null); const adx14: Array<number | null> = Array(bars.length).fill(null);
  if (bars.length > period * 2) {
    let smoothTr = tr.slice(0, period).reduce((a, b) => a + b, 0); let smoothPlus = plusDm.slice(0, period).reduce((a, b) => a + b, 0); let smoothMinus = minusDm.slice(0, period).reduce((a, b) => a + b, 0);
    const setDi = (i: number) => { if (smoothTr <= 0) return; plusDi14[i] = 100 * smoothPlus / smoothTr; minusDi14[i] = 100 * smoothMinus / smoothTr; const sum = plusDi14[i]! + minusDi14[i]!; dx[i] = sum === 0 ? 0 : 100 * Math.abs(plusDi14[i]! - minusDi14[i]!) / sum; };
    setDi(period - 1);
    for (let i = period; i < bars.length; i++) { smoothTr = smoothTr - smoothTr / period + tr[i]; smoothPlus = smoothPlus - smoothPlus / period + plusDm[i]; smoothMinus = smoothMinus - smoothMinus / period + minusDm[i]; setDi(i); }
    const firstAdxIndex = 2 * period - 1;
    const initialDx = dx.slice(period, firstAdxIndex + 1);
    if (initialDx.length === period && initialDx.every((value): value is number => value !== null)) {
      adx14[firstAdxIndex] = initialDx.reduce((sum, value) => sum + value, 0) / period;
      for (let i = firstAdxIndex + 1; i < bars.length; i++) if (dx[i] !== null) adx14[i] = (adx14[i - 1]! * (period - 1) + dx[i]!) / period;
    }
  }
  return bars.map((bar, i) => ({ ...bar, ema20: ema20[i], ema50: ema50[i], bbUpper: bbUpper[i], bbMiddle: bbMiddle[i], bbLower: bbLower[i], stochasticK: stochasticK[i], stochasticD: stochasticD[i], adx14: adx14[i], plusDi14: plusDi14[i], minusDi14: minusDi14[i] }));
}
export function calculateIndicators(bars: Candle[]): IndicatorSet | null {
  if (bars.length < MIN_ANALYSIS_CANDLES) return null;
  const closes = bars.map(bar => bar.close);
  const gains: number[] = []; const losses: number[] = [];
  for (let i = 1; i < closes.length; i++) { const delta = closes[i] - closes[i - 1]; gains.push(Math.max(delta, 0)); losses.push(Math.max(-delta, 0)); }
  let averageGain = gains.slice(0, 14).reduce((sum, value) => sum + value, 0) / 14;
  let averageLoss = losses.slice(0, 14).reduce((sum, value) => sum + value, 0) / 14;
  for (let i = 14; i < gains.length; i++) { averageGain = (averageGain * 13 + gains[i]) / 14; averageLoss = (averageLoss * 13 + losses[i]) / 14; }
  const rsi14 = averageLoss === 0 ? (averageGain === 0 ? 50 : 100) : 100 - 100 / (1 + averageGain / averageLoss);
  const tr = bars.map((bar, i) => i === 0 ? bar.high - bar.low : Math.max(bar.high - bar.low, Math.abs(bar.high - bars[i - 1].close), Math.abs(bar.low - bars[i - 1].close)));
  let atr14 = tr.slice(0, 14).reduce((sum, value) => sum + value, 0) / 14;
  for (let i = 14; i < tr.length; i++) atr14 = (atr14 * 13 + tr[i]) / 14;
  const fast = ema(closes, 12); const slow = ema(closes, 26);
  const macd: Array<number | null> = closes.map((_, i) => fast[i] === null || slow[i] === null ? null : fast[i]! - slow[i]!);
  const firstMacdIndex = macd.findIndex(value => value !== null);
  if (firstMacdIndex < 0) return null;
  const signal = ema(macd.slice(firstMacdIndex).map(value => value as number), 9);
  const latestMacd = macd.at(-1); const latestSignal = signal.at(-1);
  if (latestMacd === null || latestMacd === undefined || latestSignal === null || latestSignal === undefined) return null;
  const latest = calculateChartPoints(bars).at(-1)!;
  return { rsi14, macd: latestMacd, macdSignal: latestSignal, atr14, ema20: latest.ema20, ema50: latest.ema50, bbUpper: latest.bbUpper, bbMiddle: latest.bbMiddle, bbLower: latest.bbLower, stochasticK: latest.stochasticK, stochasticD: latest.stochasticD, adx14: latest.adx14, plusDi14: latest.plusDi14, minusDi14: latest.minusDi14 };
}
function roundDownToTick(value: number, tick: number) { return Number((Math.floor(value / tick + 1e-10) * tick).toPrecision(12)); }
function roundUpToTick(value: number, tick: number) { return Number((Math.ceil(value / tick - 1e-10) * tick).toPrecision(12)); }
function waitCard(symbol: CanonicalSymbol, reason: string, receivedAt: number | null, sourceTime: number | null): AnalysisCard {
  return { symbol, timeframe: "M15+H1", status: "wait", reason, source: "MT4_DEMO_EA", receivedAt, sourceTime, quote: null, m15: null, h1: null };
}
export function getTechnicalAnalysisSnapshot(now = Date.now()): TechnicalAnalysisSnapshot {
  const market = getMarketSnapshot(now);
  const sourceAgeMs = latestBatch?.sourceTime === undefined ? null : now - latestBatch.sourceAdvancedAt;
  const analysisFresh = market.connected && sourceAgeMs !== null && sourceAgeMs >= 0 && sourceAgeMs <= ANALYSIS_STALE_AFTER_MS;
  const sourceTime = latestBatch?.sourceTime ?? null;
  const goldSeries = latestBatch?.candles.filter(item => item.symbol === "XAUUSD") ?? [];
  const candleQuality = TIMEFRAMES.map(timeframe => assessCandleQuality(goldSeries.find(item => item.timeframe === timeframe), sourceTime));
  const priceStructure = TIMEFRAMES.map(timeframe => analyzePriceStructure(goldSeries.find(item => item.timeframe === timeframe), sourceTime));
  const cards: AnalysisCard[] = CANONICAL_SYMBOLS.map((symbol): AnalysisCard => {
    if (!market.connected) return waitCard(symbol, "تغذية الأسعار قديمة أو غير متصلة؛ لا تُستخدم البيانات السابقة لتوليد خطة.", latestBatch?.receivedAt ?? null, sourceTime);
    if (!analysisFresh) return waitCard(symbol, "لم يتقدم وقت المصدر خلال 60 ثانية؛ أُوقفت الخطط حتى وصول حركة مصدر حديثة.", latestBatch!.receivedAt, sourceTime);
    const quote = latestBatch!.quotes.find(item => item.symbol === symbol);
    if (!quote) return waitCard(symbol, "لا يوجد سعر Bid/Ask حديث لهذا الرمز.", latestBatch!.receivedAt, sourceTime);
    if (!quote.tickSize || quote.tickSize <= 0) return waitCard(symbol, "خصائص خطوة السعر غير متاحة؛ أرسل نسخة EA المحدثة قبل إنشاء مستويات الوقف والهدف.", latestBatch!.receivedAt, sourceTime);
    const m15Series = latestBatch!.candles.find(item => item.symbol === symbol && item.timeframe === "M15");
    const h1Series = latestBatch!.candles.find(item => item.symbol === symbol && item.timeframe === "H1");
    if (!m15Series || !h1Series) return waitCard(symbol, "لا تتوفر شموع مكتملة على الإطارين M15 وH1؛ حدّث EA ليجمع الشموع.", latestBatch!.receivedAt, sourceTime);
    if (m15Series.bars.length < MIN_ANALYSIS_CANDLES || h1Series.bars.length < MIN_ANALYSIS_CANDLES) return waitCard(symbol, `نحتاج ${MIN_ANALYSIS_CANDLES} شمعة مكتملة على كل إطار لحساب المؤشرات؛ المتاح M15=${m15Series.bars.length} وH1=${h1Series.bars.length}.`, latestBatch!.receivedAt, sourceTime);
    const m15Last = m15Series.bars.at(-1)!; const h1Last = h1Series.bars.at(-1)!;
    const m15Age = sourceTime! - (m15Last.time + timeframeSeconds.M15);
    const h1Age = sourceTime! - (h1Last.time + timeframeSeconds.H1);
    if (m15Age < 0 || h1Age < 0 || m15Age > timeframeSeconds.M15 * 2 || h1Age > timeframeSeconds.H1 * 2) return waitCard(symbol, "آخر شمعة مكتملة قديمة أو غير متزامنة مع وقت خادم MT4؛ لا توصية.", latestBatch!.receivedAt, sourceTime);
    const expiresAtSourceTime = m15Last.time + timeframeSeconds.M15 * 2;
    if (sourceTime! >= expiresAtSourceTime) return waitCard(symbol, "انتهت صلاحية الفكرة عند إغلاق شمعة M15 التالية؛ ننتظر بيانات شموع محدثة.", latestBatch!.receivedAt, sourceTime);
    const m15 = calculateIndicators(m15Series.bars); const h1 = calculateIndicators(h1Series.bars);
    if (!m15 || !h1 || m15.atr14 <= 0) return waitCard(symbol, "تعذر حساب RSI/MACD/ATR من الشموع المتاحة.", latestBatch!.receivedAt, sourceTime);
    const long = m15.rsi14 > 50 && m15.macd > m15.macdSignal && h1.rsi14 > 50 && h1.macd > h1.macdSignal;
    const short = m15.rsi14 < 50 && m15.macd < m15.macdSignal && h1.rsi14 < 50 && h1.macd < h1.macdSignal;
    if (!long && !short) return { symbol, timeframe: "M15+H1", status: "wait", reason: "لا يوجد اتفاق كامل بين M15 وH1 وفق قواعد RSI(14) وMACD(12,26,9).", source: "MT4_DEMO_EA", receivedAt: latestBatch!.receivedAt, sourceTime, quote: { bid: quote.bid, ask: quote.ask, tickSize: quote.tickSize }, m15, h1 };
    const side = long ? "buy" : "sell"; const entry = side === "buy" ? quote.ask : quote.bid;
    const stop = side === "buy" ? roundDownToTick(entry - 1.5 * m15.atr14, quote.tickSize) : roundUpToTick(entry + 1.5 * m15.atr14, quote.tickSize);
    const riskDistance = Math.abs(entry - stop);
    if (!Number.isFinite(stop) || stop <= 0 || riskDistance <= 0) return waitCard(symbol, "تعذر بناء وقف موجب صالح على خطوة سعر الوسيط.", latestBatch!.receivedAt, sourceTime);
    const target = side === "buy" ? roundUpToTick(entry + 2 * riskDistance, quote.tickSize) : roundDownToTick(entry - 2 * riskDistance, quote.tickSize);
    if (target <= 0) return waitCard(symbol, "تعذر بناء هدف موجب صالح.", latestBatch!.receivedAt, sourceTime);
    const plan: ManualPlan = {
      mode: "manual_plan", status: "proposed_unsubmitted", side, entryReference: entry, stop, target,
      rewardRisk: Number((Math.abs(target - entry) / riskDistance).toFixed(4)), riskPerIdeaPct: 0.5, dailyRiskCapPct: 1,
      stopMethod: "1.5x_ATR14_M15", targetMethod: "2R", expiresAtSourceTime,
      note: "خطة يدوية غير مرسلة؛ الأسعار تجريبية وغير تنفيذية. لا يُحسب حجم عقد أو مبلغ خسارة دون رأس مال ومواصفات عقد موثوقة.",
    };
    return { symbol, timeframe: "M15+H1", status: side, reason: "اتفاق مؤشرات M15 وH1 وفق القاعدة المحددة؛ الفكرة مشروطة وليست ضماناً.", source: "MT4_DEMO_EA", receivedAt: latestBatch!.receivedAt, sourceTime, quote: { bid: quote.bid, ask: quote.ask, tickSize: quote.tickSize }, m15, h1, plan };
  });
  return { connected: market.connected, analysisFresh, source: "MT4_DEMO_EA", receivedAt: latestBatch?.receivedAt ?? null, sourceTime, sourceAgeMs, cards, candleQuality, priceStructure };
}
export function getTechnicalAnalysisChart(symbol: CanonicalSymbol, timeframe: Timeframe, now = Date.now()): TechnicalChartSnapshot {
  const market = getMarketSnapshot(now);
  const sourceTime = latestBatch?.sourceTime ?? null;
  const sourceAgeMs = latestBatch?.sourceTime === undefined ? null : now - latestBatch.sourceAdvancedAt;
  const analysisFresh = market.connected && sourceAgeMs !== null && sourceAgeMs >= 0 && sourceAgeMs <= ANALYSIS_STALE_AFTER_MS;
  const base = { symbol, timeframe, connected: market.connected, analysisFresh, receivedAt: latestBatch?.receivedAt ?? null, sourceTime };
  if (!market.connected) return { ...base, reason: "تغذية MT4 قديمة أو غير متصلة؛ أُخفي الرسم حتى وصول بيانات حديثة.", bars: [] };
  if (!analysisFresh) return { ...base, reason: "وقت المصدر لم يتقدم؛ أُخفي الرسم حتى وصول شموع جديدة.", bars: [] };
  const series = latestBatch?.candles.find(item => item.symbol === symbol && item.timeframe === timeframe);
  if (!series) return { ...base, reason: `لا تتوفر شموع مكتملة للرمز ${symbol} على ${timeframe}.`, bars: [] };
  if (series.bars.length < MIN_ANALYSIS_CANDLES) return { ...base, reason: `تتوفر ${series.bars.length} شمعة فقط؛ يلزم ${MIN_ANALYSIS_CANDLES} شمعة مكتملة لحساب المؤشرات بأمان.`, bars: [] };
  const lastBar = series.bars.at(-1)!;
  const barAgeSeconds = sourceTime! - (lastBar.time + timeframeSeconds[timeframe]);
  if (barAgeSeconds < 0 || barAgeSeconds > timeframeSeconds[timeframe] * 2) return { ...base, reason: "آخر شمعة مكتملة قديمة أو غير متزامنة مع وقت خادم MT4؛ أُخفي الرسم.", bars: [] };
  return { ...base, reason: null, bars: calculateChartPoints(series.bars).slice(-100) };
}
export function resetMarketFeedForTests() { latestBatch = null; requestsByIp.clear(); }
