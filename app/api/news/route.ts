export const dynamic = "force-dynamic";

import * as OpenCC from "opencc-js";

const toTraditional = OpenCC.Converter({ from: "cn", to: "twp" });

const allowed = [
  "reuters.com",
  "apnews.com",
  "bbc.com",
  "bbc.co.uk",
  "cna.com.tw",
  "rti.org.tw",
  "pts.org.tw",
  "dw.com",
  "france24.com",
  "aljazeera.com",
  "theguardian.com",
  "un.org",
  "unmissions.org",
  "news.un.org",
];

function bingNewsUrl(query: string) {
  const url = new URL("https://www.bing.com/news/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "rss");
  return url.toString();
}

const topicPattern =
  /\b(Yemen|Houthi|Houthis|Saudi|Hormuz|Qeshm|Bandar Abbas|Red Sea|Bab al-Mandeb|Mandeb|Middle East|Iran)\b|葉門|也門|胡塞|沙烏地|沙特|荷姆茲|霍爾木茲|霍尔木兹|紅海|曼德|中東|波灣|波斯灣|伊朗/i;

const feeds = [
  {
    name: "公視中文新聞",
    provider: "bing",
    url: bingNewsUrl(
      "site:pts.org.tw (葉門 OR 胡塞 OR 荷姆茲 OR 霍爾木茲 OR 沙烏地)",
    ),
  },
  {
    name: "央廣中文新聞",
    provider: "bing",
    url: bingNewsUrl(
      "site:rti.org.tw (葉門 OR 胡塞 OR 荷姆茲 OR 霍爾木茲 OR 沙烏地)",
    ),
  },
  {
    name: "中文新聞索引",
    provider: "bing",
    url: bingNewsUrl(
      "葉門 胡塞 沙烏地 戰事 荷姆茲 海峽",
    ),
  },
  {
    name: "葉門國際新聞",
    provider: "bing",
    url: bingNewsUrl("Yemen Houthi Saudi attack fighting Mokha Mandeb"),
  },
  {
    name: "荷姆茲國際新聞",
    provider: "bing",
    url: bingNewsUrl("Strait of Hormuz Qeshm ship shipping tanker attack"),
  },
  {
    name: "Al Jazeera RSS",
    provider: "direct",
    url: "https://www.aljazeera.com/xml/rss/all.xml",
    source: "Al Jazeera",
    sourceUrl: "https://www.aljazeera.com",
  },
  {
    name: "BBC 中東 RSS",
    provider: "direct",
    url: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml",
    source: "BBC",
    sourceUrl: "https://www.bbc.co.uk",
  },
  {
    name: "聯合國中東 RSS",
    provider: "direct",
    url: "https://news.un.org/feed/subscribe/en/news/region/middle-east/feed/rss.xml",
    source: "UN News",
    sourceUrl: "https://news.un.org",
  },
] as const;

type FeedArticle = {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  language: "zh" | "en";
  translatedTitle?: string;
  translationStatus: "original" | "translated" | "unavailable";
};

const translationCache = new Map<string, string>();

function decode(s: string) {
  const entities: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
  };
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, v) => {
      const c =
        v[0].toLowerCase() === "x" ? parseInt(v.slice(1), 16) : Number(v);
      return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : "";
    })
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, n: string) => entities[n] || "")
    .replace(/<[^>]*>/g, "")
    .trim();
}

function tag(s: string, t: string) {
  return decode(
    s.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, "i"))
      ?.[1] || "",
  );
}

function trusted(s: string) {
  try {
    const u = new URL(s);
    return (
      u.protocol === "https:" &&
      allowed.some((d) => u.hostname === d || u.hostname.endsWith("." + d))
    );
  } catch {
    return false;
  }
}

function articleUrl(value: string) {
  try {
    const parsed = new URL(decode(value));
    if (
      (parsed.hostname === "bing.com" || parsed.hostname.endsWith(".bing.com")) &&
      parsed.pathname === "/news/apiclick.aspx"
    ) {
      const target = parsed.searchParams.get("url") || "";
      return trusted(target) ? target : "";
    }
    if (trusted(parsed.href) || parsed.hostname === "news.google.com") {
      return parsed.href;
    }
  } catch {}
  return "";
}

async function translateTitles(titles: string[]) {
  const translated = new Map<string, string>();
  const pending = titles.filter((title) => {
    const cached = translationCache.get(title);
    if (cached) translated.set(title, cached);
    return !cached;
  });
  if (!pending.length) return translated;

  const separator = "\n[|||]\n";
  const joined = pending.join(separator);

  const providers = [
    async () => {
      const url = new URL("https://clients5.google.com/translate_a/t");
      url.searchParams.set("client", "dict-chrome-ex");
      url.searchParams.set("sl", "en");
      url.searchParams.set("tl", "zh-TW");
      url.searchParams.set("q", joined);
      const response = await fetch(url, {
        signal: AbortSignal.timeout(5000),
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("Google translation unavailable");
      const payload = (await response.json()) as unknown;
      return Array.isArray(payload) && typeof payload[0] === "string"
        ? payload[0]
        : "";
    },
    async () => {
      const url = new URL(
        "https://translate.googleapis.com/translate_a/single",
      );
      url.searchParams.set("client", "gtx");
      url.searchParams.set("sl", "en");
      url.searchParams.set("tl", "zh-TW");
      url.searchParams.set("dt", "t");
      url.searchParams.set("q", joined);
      const response = await fetch(url, {
        signal: AbortSignal.timeout(3500),
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("Google translation unavailable");
      const payload = (await response.json()) as unknown;
      if (!Array.isArray(payload) || !Array.isArray(payload[0])) return "";
      return payload[0]
        .map((segment: unknown) =>
          Array.isArray(segment) && typeof segment[0] === "string"
            ? segment[0]
            : "",
        )
        .join("");
    },
    async () => {
      const url = new URL("https://api.mymemory.translated.net/get");
      url.searchParams.set("q", joined);
      url.searchParams.set("langpair", "en|zh-TW");
      const response = await fetch(url, {
        signal: AbortSignal.timeout(3000),
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("MyMemory translation unavailable");
      const payload = (await response.json()) as {
        responseData?: { translatedText?: unknown };
      };
      return typeof payload.responseData?.translatedText === "string"
        ? payload.responseData.translatedText
        : "";
    },
  ];

  for (const provider of providers) {
    try {
      const parts = decode(await provider())
        .split(/\s*\[\|\|\|\]\s*/)
        .map((part) => toTraditional(part.trim()).slice(0, 800));
      if (parts.length !== pending.length) continue;

      for (let index = 0; index < pending.length; index += 1) {
        const title = pending[index];
        const value = parts[index];
        if (
          !value ||
          value.toLowerCase() === title.toLowerCase() ||
          /QUERY LENGTH LIMIT EXCEEDED/i.test(value)
        ) {
          throw new Error("Invalid translation");
        }
        translationCache.set(title, value);
        translated.set(title, value);
      }
      while (translationCache.size > 300) {
        const oldest = translationCache.keys().next().value;
        if (!oldest) break;
        translationCache.delete(oldest);
      }
      return translated;
    } catch {}
  }
  throw new Error("Translation unavailable");
}

export async function GET() {
  const checkedAt = new Date().toISOString();
  const results = await Promise.allSettled(
    feeds.map(async (feed) => {
      const response = await fetch(feed.url, {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        headers: {
          Accept: "application/rss+xml, application/xml, text/xml",
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
      });
      if (!response.ok) throw new Error("Source unavailable");
      const xml = await response.text();
      if (xml.length > 2_000_000 || !xml.includes("<rss")) {
        throw new Error("Invalid feed");
      }
      return (xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/g) || [])
        .slice(0, 100)
        .flatMap((item): FeedArticle[] => {
          const rawLink = tag(item, "link");
          const url = articleUrl(rawLink);
          const sourceUrl =
            feed.provider === "direct"
              ? feed.sourceUrl
              : feed.provider === "bing"
                ? url
                : decode(
                    item.match(/<source\b[^>]*url=["']([^"']+)["']/i)?.[1] ||
                      "",
                  );
          if (!trusted(sourceUrl)) return [];
          const source =
            feed.provider === "direct"
              ? feed.source
              : feed.provider === "bing"
                ? tag(item, "News:Source")
                : tag(item, "source");
          const raw = tag(item, "title");
          const description = tag(item, "description");
          const date = new Date(tag(item, "pubDate"));
          if (!url) {
            return [];
          }
          const topicText =
            feed.provider === "direct" ? `${raw} ${description}` : raw;
          if (!topicPattern.test(topicText)) {
            return [];
          }
          const age = Date.now() - date.getTime();
          if (
            !Number.isFinite(age) ||
            age < -3600000 ||
            age > 14 * 86400000 ||
            !raw ||
            !source
          ) {
            return [];
          }
          const suffix = " - " + source;
          const clipped = (
            raw.endsWith(suffix) ? raw.slice(0, -suffix.length) : raw
          ).slice(0, 600);
          const language = /[\u3400-\u9fff]/.test(clipped) ? "zh" : "en";
          return [
            {
              id: url,
              title: clipped,
              url,
              source: source.slice(0, 120),
              publishedAt: date.toISOString(),
              language,
              translationStatus: language === "zh" ? "original" : "unavailable",
            },
          ];
        });
    }),
  );

  const sources = results.map((result, index) => ({
    name: feeds[index].name,
    ok: result.status === "fulfilled",
    count: result.status === "fulfilled" ? result.value.length : 0,
  }));
  const all = results
    .flatMap((result) => (result.status === "fulfilled" ? result.value : []))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const seen = new Set<string>();
  const articles = all
    .filter((article) => {
      const key = article.title
        .replace(/｜\d{8}.*$/, "")
        .toLowerCase()
        .replace(/\s+/g, "");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 40);

  let translationBudget = 4000;
  const queue = articles.filter((article) => {
    if (article.language !== "en" || article.title.length > translationBudget) {
      return false;
    }
    translationBudget -= article.title.length;
    return true;
  });
  try {
    const translations = await translateTitles(queue.map((article) => article.title));
    for (const article of queue) {
      const translatedTitle = translations.get(article.title);
      if (translatedTitle) {
        article.translatedTitle = translatedTitle;
        article.translationStatus = "translated";
      }
    }
  } catch {
    for (const article of queue) article.translationStatus = "unavailable";
  }

  const count = sources.filter((source) => source.ok).length;
  return Response.json(
    {
      articles,
      sources,
      checkedAt,
      status:
        count === feeds.length
          ? "live"
          : count > 0
            ? "partial"
            : "unavailable",
    },
    {
      headers: {
        "Cache-Control": "no-store",
        "CDN-Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
