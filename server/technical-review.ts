import type { TechnicalReviewPayload } from "../shared/technical-review";
import type { TechnicalAnalysisSnapshot } from "./mt4-bridge";

const LIMITS = [
  "مصدر السعر MT4 Demo EA واحد؛ لا يوجد تحقق مستقل من وسيط أو سوق ثانٍ.",
  "لا تتضمن اللقطة حجم تداول أو عمق سوق أو دفتر أوامر أو منطقة زمنية موثقة لجلسات الوسيط.",
  "الفواصل بين الشموع كما وردت من المصدر، ولا تكفي وحدها لإثبات شموع مفقودة أو تفسير ساعات السوق.",
  "بنية السعر والمناطق وصف آلي تقريبي من الشموع المتاحة؛ لا تمثل قراءة بشرية أو توقعاً أو مستويات تنفيذ.",
  "هذا سجل سياق للمراجعة فقط؛ لا ينشئ إشارة ولا يعيد حساب أو تغيير BUY/SELL/WAIT أو الوقف/الهدف ولا ينفذ أوامر.",
];

export function buildTechnicalReviewPayload(snapshot: TechnicalAnalysisSnapshot): TechnicalReviewPayload {
  const sourceStatus: TechnicalReviewPayload["sourceStatus"] = !snapshot.connected
    ? "disconnected_or_stale"
    : !snapshot.analysisFresh
      ? "connected_source_stale"
      : "connected_fresh";
  return {
    schemaVersion: 1,
    symbol: "XAUUSD",
    source: snapshot.source,
    sourceStatus,
    sourceTime: snapshot.sourceTime,
    receivedAt: snapshot.receivedAt,
    analysisFresh: snapshot.analysisFresh,
    candleQuality: snapshot.candleQuality.map(report => ({ ...report })),
    priceStructure: snapshot.priceStructure.map(report => ({
      ...report,
      resistance: report.resistance.map(zone => ({ ...zone })),
      support: report.support.map(zone => ({ ...zone })),
    })),
    limits: [...LIMITS],
    reviewOnly: true,
  };
}
