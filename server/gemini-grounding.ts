export type GroundingSource = { title: string; url: string };
export type GoldNewsBrief = {
  text: string;
  sources: GroundingSource[];
  generatedAt: number;
  model: string;
};

const GEMINI_MODEL = "gemini-3.8-flash";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
const MAX_TEXT_LENGTH = 3500;

type JsonRecord = Record<string, unknown>;
function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseGeminiGroundedResponse(value: unknown): Pick<GoldNewsBrief, "text" | "sources"> | null {
  if (!isRecord(value) || !Array.isArray(value.candidates)) return null;
  const candidate = value.candidates.find(isRecord);
  if (!candidate || !isRecord(candidate.content) || !Array.isArray(candidate.content.parts)) return null;
  const text = candidate.content.parts
    .filter(isRecord)
    .map(part => typeof part.text === "string" ? part.text : "")
    .join("\n")
    .trim()
    .slice(0, MAX_TEXT_LENGTH);
  if (!text || !isRecord(candidate.groundingMetadata) || !Array.isArray(candidate.groundingMetadata.groundingChunks)) return null;

  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of candidate.groundingMetadata.groundingChunks) {
    if (!isRecord(chunk) || !isRecord(chunk.web)) continue;
    const url = typeof chunk.web.uri === "string" ? chunk.web.uri : "";
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" || seen.has(parsed.href)) continue;
      seen.add(parsed.href);
      const title = typeof chunk.web.title === "string" && chunk.web.title.trim()
        ? chunk.web.title.trim().slice(0, 240)
        : parsed.hostname;
      sources.push({ title, url: parsed.href });
      if (sources.length >= 8) break;
    } catch {
      continue;
    }
  }
  return sources.length ? { text, sources } : null;
}

export async function requestGoldNewsBrief(options: {
  apiKey?: string;
  fetcher?: typeof fetch;
  now?: number;
} = {}): Promise<GoldNewsBrief> {
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey?.trim()) throw new Error("GEMINI_NOT_CONFIGURED");
  const fetcher = options.fetcher ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetcher(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey.trim() },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "أنت باحث سياق اقتصادي للذهب XAUUSD، لا محلل تداول ولا مستشار استثماري. استخدم Google Search grounding للبحث عن حقائق حديثة فقط. فرّق بوضوح بين إعلان رسمي، خبر صحفي، وتفسير. اذكر تاريخ ووقت النشر والمنطقة الزمنية كما يذكرها المصدر، ولا تخمّنها. أعط أولوية للمصادر الرسمية للبنوك المركزية والجهات الإحصائية ومصادر الأخبار المالية المعروفة. لا تخترع مواعيد أو أرقاماً. لا تصدر BUY أو SELL أو WAIT ولا أسعار دخول أو وقف أو أهداف أو توصيات أو قرارات مخاطر. إذا تعذر التحقق من معلومة فقل ذلك صراحة. أجب بالعربية الموجزة." }] },
        contents: [{ role: "user", parts: [{ text: `ابحث الآن عن أحدث الأخبار الاقتصادية الموثوقة التي قد تكون ذات صلة بسياق الذهب XAUUSD، المنشورة خلال آخر 24 ساعة، وأي إعلانات اقتصادية مجدولة مؤكدة خلال 24 ساعة قادمة إذا وجدت مصادر موثوقة لها. ركز على الفائدة والاحتياطي الفيدرالي والتضخم والوظائف والدولار والبنوك المركزية. لخّص الحقائق المؤكدة، وقت النشر أو الحدث كما أورده المصدر، ولماذا قد تكون ذات صلة بالسياق فقط من دون توقع حركة السعر. إذا لم تجد أخباراً حديثة موثقة، قل ذلك ولا تملأ الفراغ بتكهنات. تاريخ الطلب UTC: ${new Date(options.now ?? Date.now()).toISOString()}.` }] }],
        tools: [{ googleSearch: {} }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 900 },
      }),
    });
    if (!response.ok) throw new Error(`GEMINI_HTTP_${response.status}`);
    const payload: unknown = await response.json();
    const parsed = parseGeminiGroundedResponse(payload);
    if (!parsed) throw new Error("GEMINI_NO_GROUNDED_SOURCES");
    return { ...parsed, generatedAt: options.now ?? Date.now(), model: GEMINI_MODEL };
  } finally {
    clearTimeout(timeout);
  }
}
