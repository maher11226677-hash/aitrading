export type GoldNewsFeedItem = {
  title: string;
  url: string;
  summary: string;
  publishedAt: number | null;
  source: string;
};
export type GoldNewsFeedResult = {
  checkedAt: number;
  items: GoldNewsFeedItem[];
  feeds: Array<{ source: string; successful: boolean; items: number }>;
  mode: "official_rss";
};

type FeedDefinition = { source: string; url: string; hosts: string[] };
const FEEDS: FeedDefinition[] = [
  { source: "الاحتياطي الفيدرالي · السياسة النقدية", url: "https://www.federalreserve.gov/feeds/press_monetary.xml", hosts: ["www.federalreserve.gov", "federalreserve.gov"] },
  { source: "BLS · مؤشر أسعار المستهلك CPI", url: "https://www.bls.gov/feed/cpi.rss", hosts: ["www.bls.gov", "bls.gov"] },
  { source: "BLS · تقرير التوظيف", url: "https://www.bls.gov/feed/empsit.rss", hosts: ["www.bls.gov", "bls.gov"] },
  { source: "BEA · الإصدارات الاقتصادية", url: "https://apps.bea.gov/rss/rss.xml", hosts: ["apps.bea.gov", "www.bea.gov", "bea.gov"] },
];
const MAX_FEED_CHARS = 300_000;
const MAX_ITEMS_PER_FEED = 8;
const RECENT_DAYS = 45;

function decodeXml(value: string): string {
  return value
    .replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/i, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x([\da-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function tagContent(block: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}\\s*>`, "i"));
    if (match) return decodeXml(match[1]);
  }
  return "";
}

function entryUrl(block: string): string {
  const links = [...block.matchAll(/<link\b([^>]*)>([\s\S]*?)<\/link\s*>|<link\b([^>]*)\/>/gi)];
  for (const match of links) {
    const attrs = match[1] ?? match[3] ?? "";
    const rel = attrs.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    if (rel && rel !== "alternate") continue;
    const href = attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    const value = decodeXml(href ?? match[2] ?? "");
    if (value) return value;
  }
  return "";
}

function safeSourceUrl(value: string, hosts: string[]): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !hosts.includes(url.hostname.toLowerCase())) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function parseOfficialFeed(xml: string, feed: FeedDefinition): GoldNewsFeedItem[] {
  if (xml.length > MAX_FEED_CHARS) return [];
  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)];
  const items: GoldNewsFeedItem[] = [];
  for (const [, , block] of blocks) {
    const title = tagContent(block, ["title"]);
    const url = safeSourceUrl(entryUrl(block) || tagContent(block, ["link"]), feed.hosts);
    if (!title || !url) continue;
    const dateText = tagContent(block, ["published", "updated", "pubDate", "dc:date"]);
    const parsedDate = dateText ? Date.parse(dateText) : Number.NaN;
    const summary = tagContent(block, ["summary", "description", "content"]);
    items.push({
      title: title.slice(0, 300),
      url,
      summary: summary.slice(0, 420),
      publishedAt: Number.isFinite(parsedDate) ? parsedDate : null,
      source: feed.source,
    });
    if (items.length >= MAX_ITEMS_PER_FEED) break;
  }
  return items;
}

async function readFeed(feed: FeedDefinition, now: number, fetcher: typeof fetch) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetcher(feed.url, {
      headers: { Accept: "application/atom+xml, application/rss+xml, application/xml, text/xml", "User-Agent": "AitradingCompanyGoldNews/1.0" },
      signal: controller.signal,
    });
    if (!response.ok) return { source: feed.source, successful: false, items: [] as GoldNewsFeedItem[] };
    const xml = await response.text();
    if (xml.length > MAX_FEED_CHARS) return { source: feed.source, successful: false, items: [] as GoldNewsFeedItem[] };
    const minTime = now - RECENT_DAYS * 24 * 60 * 60 * 1000;
    const items = parseOfficialFeed(xml, feed).filter(item => item.publishedAt === null || item.publishedAt >= minTime);
    return { source: feed.source, successful: true, items };
  } catch {
    return { source: feed.source, successful: false, items: [] as GoldNewsFeedItem[] };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchOfficialGoldNews(options: { now?: number; fetcher?: typeof fetch } = {}): Promise<GoldNewsFeedResult> {
  const checkedAt = options.now ?? Date.now();
  const fetcher = options.fetcher ?? fetch;
  const results = await Promise.all(FEEDS.map(feed => readFeed(feed, checkedAt, fetcher)));
  if (!results.some(result => result.successful)) throw new Error("GOLD_NEWS_FEEDS_UNAVAILABLE");
  const seen = new Set<string>();
  const items = results
    .flatMap(result => result.items)
    .filter(item => {
      if (seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    })
    .sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
  return {
    checkedAt,
    items,
    feeds: results.map(({ source, successful, items: feedItems }) => ({ source, successful, items: feedItems.length })),
    mode: "official_rss",
  };
}
