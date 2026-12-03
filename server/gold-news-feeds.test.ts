import { describe, expect, it, vi } from "vitest";
import { fetchOfficialGoldNews, parseOfficialFeed } from "./gold-news-feeds";
const feed = { source: "BLS", url: "https://www.bls.gov/feed/cpi.rss", hosts: ["www.bls.gov"] };
describe("official gold news feeds", () => {
  it("parses Atom with date, excerpt, and official link", () => {
    const atom = `<feed><entry><title>CPI report</title><link rel="alternate" href="https://www.bls.gov/news.release/cpi.htm"/><updated>2026-12-02T12:00:00Z</updated><summary>Headline excerpt</summary></entry></feed>`;
    expect(parseOfficialFeed(atom, feed)[0]).toMatchObject({ title: "CPI report", summary: "Headline excerpt", url: "https://www.bls.gov/news.release/cpi.htm", source: "BLS" });
  });
  it("rejects insecure or off-domain links", () => {
    const xml = `<rss><item><title>Unsafe</title><link>http://www.bls.gov/a</link></item><item><title>External</title><link>https://evil.example/a</link></item></rss>`;
    expect(parseOfficialFeed(xml, feed)).toEqual([]);
  });
  it("returns successful feeds while reporting failures", async () => {
    const now = Date.parse("2026-12-02T12:00:00Z");
    const fetcher = vi.fn(async (input: string | URL | Request) => String(input).includes("cpi.rss")
      ? new Response(`<feed><entry><title>CPI</title><link href="https://www.bls.gov/cpi"/><updated>2026-12-02T10:00:00Z</updated></entry></feed>`, { status: 200 })
      : new Response("unavailable", { status: 503 }));
    const result = await fetchOfficialGoldNews({ now, fetcher: fetcher as typeof fetch });
    expect(result.items).toHaveLength(1);
    expect(result.feeds.some(item => !item.successful)).toBe(true);
  });
});
