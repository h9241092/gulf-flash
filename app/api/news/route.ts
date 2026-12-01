import * as OpenCC from "opencc-js";
import type { Article, NewsFeed, SourceState } from "../../news-types";

export const dynamic = "force-dynamic";

const toTraditional = OpenCC.Converter({ from: "cn", to: "twp" });
const hour = 3_600_000;
const topic = /\b(Yemen|Houthi|Houthis|Saudi|Hormuz|Red Sea|Bab[ -](?:el|al)[ -]Mandeb)\b|葉門|也門|胡塞|沙烏地|沙特|荷姆茲|霍爾木茲|霍尔木兹|紅海|曼德/i;
const han = /[\u3400-\u9fff]/;
const publishers = [
  "reuters.com", "apnews.com", "bbc.com", "bbc.co.uk", "cna.com.tw",
  "rti.org.tw", "pts.org.tw", "dw.com", "france24.com", "aljazeera.com",
  "theguardian.com", "un.org", "unmissions.org", "wfp.org", "iom.int",
];

function searchNews(query: string, locale: "en" | "zh") {
  const url = new URL("https://news.google.com/rss/search");
  url.searchParams.set("q", query + " when:2d");
  url.searchParams.set("hl", locale === "zh" ? "zh-TW" : "en-US");
  url.searchParams.set("gl", locale === "zh" ? "TW" : "US");
  url.searchParams.set("ceid", locale === "zh" ? "TW:zh-Hant" : "US:en");
  return url.href;
}

const feeds = [
  { name: "中央社國際 RSS", source: "中央社", url: "https://feeds.feedburner.com/rsscna/intworld" },
  { name: "Al Jazeera RSS", source: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" },
  { name: "BBC 中東 RSS", source: "BBC", url: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml" },
  { name: "France 24 中東 RSS", source: "France 24", url: "https://www.france24.com/en/middle-east/rss" },
  { name: "The Guardian 中東 RSS", source: "The Guardian", url: "https://www.theguardian.com/world/middleeast/rss" },
  { name: "聯合國中東 RSS", source: "UN News", url: "https://news.un.org/feed/subscribe/en/news/region/middle-east/feed/rss.xml" },
  { name: "Reuters／AP 新聞索引", url: searchNews("(Yemen OR Houthi OR Saudi OR Hormuz OR \"Red Sea\") (site:reuters.com OR site:apnews.com)", "en") },
  { name: "中文新聞索引", url: searchNews("葉門 OR 胡塞 OR 荷姆茲 OR 沙烏地 OR 霍爾木茲", "zh") },
  { name: "紅海與荷姆茲新聞索引", url: searchNews("\"Strait of Hormuz\" OR \"Bab el-Mandeb\" OR \"Red Sea\" shipping", "en") },
] as const;

function decode(value: string) {
  const entities: Record<string, string> = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  };

  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, digits: string) => {
      const hex = digits[0].toLowerCase() === "x";
      const code = parseInt(hex ? digits.slice(1) : digits, hex ? 16 : 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => entities[name])
    .replace(/<[^>]*>/g, "")
    .trim();
}

function tag(xml: string, name: string) {
  return decode(xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1] || "");
}

function isPublisher(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      publishers.some((host) => url.hostname === host || url.hostname.endsWith("." + host));
  } catch {
    return false;
  }
}

function readLink(value: string, indexed: boolean) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return "";
    if (!isPublisher(url.href) &&
      !(indexed && url.hostname === "news.google.com" && url.pathname.startsWith("/rss/articles/"))) {
      return "";
    }
    for (const key of [...url.searchParams.keys()]) {
      if (key.startsWith("utm_") || key === "traffic_source" || key === "at_medium" || key === "at_campaign") {
        url.searchParams.delete(key);
      }
    }
    url.hash = "";
    return url.href;
  } catch {
    return "";
  }
}

async function readSource(feed: (typeof feeds)[number], now: number): Promise<Article[]> {
  const response = await fetch(feed.url, {
    signal: AbortSignal.timeout(6_000),
    headers: { Accept: "application/rss+xml, application/xml, text/xml" },
  });
  if (!response.ok) throw new Error("RSS request failed");

  const xml = await response.text();
  if (xml.length > 2_000_000 || !/<rss[\s>]/i.test(xml)) throw new Error("Invalid RSS");

  return (xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [])
    .slice(0, 100)
    .flatMap((item): Article[] => {
      const indexed = !("source" in feed);
      if (indexed) {
        const attributedUrl = decode(item.match(/<source\b[^>]*url=["']([^"']+)["']/i)?.[1] || "");
        if (!isPublisher(attributedUrl)) return [];
      }

      const url = readLink(tag(item, "feedburner:origLink") || tag(item, "link"), indexed);
      const source = "source" in feed ? feed.source : tag(item, "source");
      const rawTitle = tag(item, "title");
      const published = Date.parse(tag(item, "pubDate"));
      if (!url || !source || !rawTitle || !topic.test(rawTitle + " " + tag(item, "description")) ||
        !Number.isFinite(published) || published > now + hour || published < now - 48 * hour) {
        return [];
      }

      const suffix = " - " + source;
      const title = (rawTitle.endsWith(suffix) ? rawTitle.slice(0, -suffix.length) : rawTitle).slice(0, 600);
      const language = han.test(title) ? "zh" : "en";
      const updated = Date.parse(tag(item, "updated") || tag(item, "atom:updated") || tag(item, "dc:modified"));
      return [{
        id: url,
        title,
        url,
        source: source.slice(0, 120),
        publishedAt: new Date(published).toISOString(),
        updatedAt: updated >= published && updated <= now + hour ? new Date(updated).toISOString() : null,
        language,
        translationStatus: language === "zh" ? "original" : "unavailable",
      }];
    });
}

const translations = new Map<string, string>();

function rememberTranslation(title: string, value: string) {
  if (!han.test(value)) return;
  const normalized = toTraditional(value.trim())
    .replaceAll("也門", "葉門")
    .replaceAll("沙特阿拉伯", "沙烏地阿拉伯")
    .replaceAll("霍爾木茲", "荷姆茲");
  if (translations.size >= 400) {
    const oldest = translations.keys().next().value;
    if (oldest) translations.delete(oldest);
  }
  translations.set(title, normalized.slice(0, 800));
}

async function getTranslation(url: URL): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(3_000),
  });
  if (!response.ok) throw new Error("Translation unavailable");
  return response.json();
}

async function translateBatch(titles: string[]) {
  const separator = "\n[|||]\n";
  for (const provider of ["chrome", "google"] as const) {
    try {
      const chrome = provider === "chrome";
      const url = new URL(chrome
        ? "https://clients5.google.com/translate_a/t"
        : "https://translate.googleapis.com/translate_a/single");
      url.search = new URLSearchParams({
        client: chrome ? "dict-chrome-ex" : "gtx", sl: "en", tl: "zh-TW",
        ...(chrome ? {} : { dt: "t" }), q: titles.join(separator),
      }).toString();
      const payload = await getTranslation(url);
      if (!Array.isArray(payload)) continue;
      const value = chrome
        ? payload[0]
        : Array.isArray(payload[0]) ? payload[0].map((part: unknown) =>
          Array.isArray(part) && typeof part[0] === "string" ? part[0] : "",
        ).join("") : "";
      if (typeof value !== "string") continue;
      const parts = value.split(/\s*\[\|\|\|\]\s*/);
      if (parts.length !== titles.length) continue;
      parts.forEach((part, index) => rememberTranslation(titles[index], part));
      if (titles.every((title) => translations.has(title))) return;
    } catch {
      // Try the next provider if this response failed or was rate limited.
    }
  }
}

async function translateArticles(articles: Article[], prior: NewsFeed | undefined) {
  prior?.articles.forEach(({ title, translatedTitle }) => {
    if (translatedTitle) rememberTranslation(title, translatedTitle);
  });

  const pending = [...new Set(articles.filter((item) => item.language === "en")
    .map((item) => item.title))].filter((title) => !translations.has(title)).slice(0, 28);
  const batches: string[][] = [];
  for (let index = 0; index < pending.length; index += 4) {
    batches.push(pending.slice(index, index + 4));
  }
  await Promise.all(batches.map(translateBatch));

  // Individual requests avoid the provider's length limit and preserve successful batches.
  const missing = pending.filter((title) => !translations.has(title) &&
    new TextEncoder().encode(title).length <= 500).slice(0, 6);
  await Promise.all(missing.map(async (title) => {
    try {
      const url = new URL("https://api.mymemory.translated.net/get");
      url.search = new URLSearchParams({ q: title, langpair: "en|zh-TW" }).toString();
      const payload = await getTranslation(url) as {
        responseStatus?: number; responseData?: { translatedText?: string };
      } | null;
      const value = payload?.responseData?.translatedText;
      if (payload?.responseStatus === 200 && typeof value === "string") {
        rememberTranslation(title, decode(value));
      }
    } catch {
      // The page can try its own fallback or show the original headline.
    }
  }));

  return articles.map((article): Article => {
    const translatedTitle = translations.get(article.title);
    return translatedTitle && article.language === "en"
      ? { ...article, translatedTitle, translationStatus: "translated" }
      : article;
  });
}

function uniqueArticles(articles: Article[]): Article[] {
  const urls = new Set<string>();
  const titles = new Set<string>();
  return articles.filter((item) => {
    const key = item.title.toLowerCase().replace(/[\s\p{P}]+/gu, "");
    if (urls.has(item.url) || titles.has(key)) return false;
    urls.add(item.url);
    titles.add(key);
    return true;
  }).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 40);
}

let lastSnapshot: NewsFeed | undefined;
const refreshInterval = 90_000;
const staleLimit = 12 * hour;

async function refreshNews(prior: NewsFeed | undefined, now: number): Promise<NewsFeed> {
  const results = await Promise.allSettled(feeds.map((feed) => readSource(feed, now)));
  const sources = results.map((result, index) => {
    const count = result.status === "fulfilled" ? result.value.length : 0;
    const status: SourceState = result.status === "rejected" ? "unavailable" : count ? "articles" : "empty";
    return { name: feeds[index].name, status, count };
  });

  const fresh = uniqueArticles(results.flatMap((result) => result.status === "fulfilled" ? result.value : []));
  const checkedAt = new Date(now).toISOString();
  const contentAt = prior?.contentAt;
  if (!fresh.length && contentAt && now - Date.parse(contentAt) < staleLimit && prior.articles.length) {
    return { articles: prior.articles, sources, checkedAt, contentAt, status: "stale" };
  }

  const failures = sources.filter((source) => source.status === "unavailable").length;
  const recentPrior = failures && prior
    ? prior.articles.filter((article) => Date.parse(article.publishedAt) >= now - 48 * hour)
    : [];
  return {
    articles: fresh.length ? await translateArticles(uniqueArticles([...fresh, ...recentPrior]), prior) : [],
    sources,
    checkedAt,
    contentAt: fresh.length ? checkedAt : null,
    status: fresh.length
      ? failures ? "partial" : "live"
      : failures === sources.length ? "unavailable" : failures ? "partial" : "empty",
  };
}

function cacheTarget(request: Request) {
  const edgeCache = (globalThis.caches as (CacheStorage & { default?: Cache }) | undefined)?.default;
  const key = new Request(new URL("/_gulf-flash/news-snapshot-v2", request.url));
  return { edgeCache, key };
}

async function readPrior(edgeCache: Cache | undefined, key: Request) {
  try {
    const data = await edgeCache?.match(key);
    const stored = data ? await data.json() as NewsFeed : undefined;
    if (stored && (!lastSnapshot || stored.checkedAt > lastSnapshot.checkedAt)) return stored;
  } catch {
    // Local preview and restricted runtimes may not have an edge cache.
  }
  return lastSnapshot;
}

export async function GET(request: Request) {
  const { edgeCache, key } = cacheTarget(request);
  const prior = await readPrior(edgeCache, key);
  const now = Date.now();
  let feed: NewsFeed;
  if (prior && now - Date.parse(prior.checkedAt) < refreshInterval) {
    feed = prior;
  } else {
    feed = await refreshNews(prior, now);
    if (!lastSnapshot || feed.checkedAt >= lastSnapshot.checkedAt) {
      lastSnapshot = feed;
      try {
        await edgeCache?.put(key, Response.json(feed, {
          headers: { "Cache-Control": "public, max-age=43200" },
        }));
      } catch {
        // Keep serving the current snapshot from this worker.
      }
    }
  }

  return Response.json(feed, {
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
