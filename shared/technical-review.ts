import type { CandleQualityReport, PriceStructureReport } from "../server/mt4-bridge";

export type TechnicalReviewPayload = {
  schemaVersion: 1;
  symbol: "XAUUSD";
  source: "MT4_DEMO_EA";
  sourceStatus: "connected_fresh" | "connected_source_stale" | "disconnected_or_stale";
  sourceTime: number | null;
  receivedAt: number | null;
  analysisFresh: boolean;
  candleQuality: CandleQualityReport[];
  priceStructure: PriceStructureReport[];
  limits: string[];
  reviewOnly: true;
};

export type TechnicalReviewReport = {
  id: string;
  symbol: "XAUUSD";
  reviewerEmployeeId: "risk";
  source: "MT4_DEMO_EA";
  sourceTime: number | null;
  receivedAt: Date | null;
  payload: TechnicalReviewPayload;
  status: "pending_review" | "reviewed";
  reviewedAt: Date | null;
  createdAt: Date;
};
