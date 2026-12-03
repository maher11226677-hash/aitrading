import { describe, expect, it, vi } from "vitest";
import { parseGeminiGroundedResponse, requestGoldNewsBrief } from "./gemini-grounding";

function payload(uri = "https://example.com/gold-news") {
  return {
    candidates: [{
      content: { parts: [{ text: "ملخص خبر موثق عن الذهب." }] },
      groundingMetadata: {
        groundingChunks: [
          { web: { title: "مصدر خبري", uri } },
          { web: { title: "نسخة مكررة", uri } },
          { web: { title: "مصدر غير مشفر", uri: "http://unsafe.example/news" } },
          { web: { title: "رابط باطل", uri: "not-a-url" } },
        ],
      },
    }],
  };
}

describe("Gemini grounded gold-news adapter", () => {
  it("extracts brief text and distinct HTTPS sources only", () => {
    expect(parseGeminiGroundedResponse(payload())).toEqual({
      text: "ملخص خبر موثق عن الذهب.",
      sources: [{ title: "مصدر خبري", url: "https://example.com/gold-news" }],
    });
  });

  it("fails closed if Gemini provides no grounding citations", () => {
    expect(parseGeminiGroundedResponse({
      candidates: [{ content: { parts: [{ text: "نص غير موثق" }] } }],
    })).toBeNull();
  });

  it("uses Google Search grounding and keeps the API key in a header", async () => {
    let requestUrl = "";
    let requestHeaders: HeadersInit | undefined;
    let requestBody = "";
    const fetcher: typeof fetch = vi.fn(async (input, init) => {
      requestUrl = String(input);
      requestHeaders = init?.headers;
      requestBody = String(init?.body);
      return new Response(JSON.stringify(payload()), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    const result = await requestGoldNewsBrief({ apiKey: "unit-test-key", fetcher, now: 1_700_000_000_000 });
    expect(result).toMatchObject({ text: "ملخص خبر موثق عن الذهب.", generatedAt: 1_700_000_000_000, model: "gemini-3.8-flash" });
    expect(requestUrl).toContain("generativelanguage.googleapis.com/v1beta/models/");
    expect(requestUrl).not.toContain("unit-test-key");
    expect(new Headers(requestHeaders).get("x-goog-api-key")).toBe("unit-test-key");
    expect(JSON.parse(requestBody).tools).toEqual([{ googleSearch: {} }]);
  });

  it("does not call Gemini when the API key is absent", async () => {
    const fetcher = vi.fn();
    await expect(requestGoldNewsBrief({ apiKey: "", fetcher })).rejects.toThrow("GEMINI_NOT_CONFIGURED");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
