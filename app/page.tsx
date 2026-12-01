"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Radio,
  ArrowUpRight,
  RefreshCw,
  MapPin,
  FileCheck2,
  Clock3,
  LocateFixed,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/components/ui/tabs";
import ConflictMap from "./conflict-map";
import OilTicker from "./oil-ticker";
import { events, type MapEvent } from "./map-data";
import type { Article, NewsFeed as Feed } from "./news-types";

const eventsNewestFirst = [...events].sort((a, b) =>
  b.date.localeCompare(a.date),
);
const refreshIntervalMs = 5 * 60 * 1000;

const aliases: Record<string, string> = {
  mokha: "Mokha|Mocha|摩卡",
  mayun: "Mayun|Perim|馬雲|丕林",
  taiz: "Taiz|Taizz|塔伊茲",
  hudaydah: "Hudaydah|Hodeidah|Hodeida|荷台達",
  marib: "Ma.rib|Marib|馬里卜",
  hormuz: "Strait of Hormuz|Hormuz|荷姆茲|霍爾木茲|霍尔木兹",
};

const places = [
  {
    name: "薩那",
    en: "Sanaa",
    lon: 44.21,
    lat: 15.35,
    re: /Sana[’'‘]?a|Sanaa|薩那|萨那/i,
  },
  {
    name: "亞丁",
    en: "Aden",
    lon: 45.03,
    lat: 12.8,
    re: /\bAden\b|亞丁|亚丁/i,
  },
  {
    name: "吉贊",
    en: "Jizan",
    lon: 42.57,
    lat: 16.89,
    re: /Jizan|Jazan|吉贊|吉赞/i,
  },
  {
    name: "奈季蘭",
    en: "Najran",
    lon: 44.23,
    lat: 17.49,
    re: /Najran|奈季蘭|奈季兰/i,
  },
  {
    name: "延布",
    en: "Yanbu",
    lon: 38.06,
    lat: 24.09,
    re: /Yanbu|延布/i,
  },
  {
    name: "利雅德",
    en: "Riyadh",
    lon: 46.68,
    lat: 24.71,
    re: /Riyadh|利雅德/i,
  },
  {
    name: "艾卜哈",
    en: "Abha",
    lon: 42.66,
    lat: 18.24,
    re: /\bAbha\b|艾卜哈|艾卜哈/i,
  },
  {
    name: "卡達北方海域",
    en: "North of Qatar",
    lon: 51.25,
    lat: 26.98,
    re: /Madinat ash Shamal|north of Qatar|卡達北方|卡塔爾北方/i,
    precision: "海域概略位置・自動地名配對",
  },
  {
    name: "卡布布山區",
    en: "Kahboub Mountains",
    lon: 43.65,
    lat: 12.94,
    re: /Kahboub|Kahbub|卡布布|卡赫布布/i,
    precision: "山區概略位置・自動地名配對",
  },
  {
    name: "曼德海峽",
    en: "Bab al-Mandeb",
    lon: 43.32,
    lat: 12.58,
    re: /Bab[ -]?(?:al-?)?Mandeb|曼德海峽|曼德/i,
    precision: "海峽區域・自動地名配對",
  },
  {
    name: "拉赫季",
    en: "Lahj",
    lon: 44.88,
    lat: 13.06,
    re: /\bLahj\b|Lahej|拉赫季|拉赫吉/i,
  },
  {
    name: "麥加",
    en: "Mecca",
    lon: 39.83,
    lat: 21.42,
    re: /\bMecca\b|\bMakkah\b|麥加|麦加/i,
  },
  {
    name: "吉布地",
    en: "Djibouti",
    lon: 43.15,
    lat: 11.59,
    re: /\bDjibouti\b|吉布地/i,
  },
  {
    name: "格什姆島",
    en: "Qeshm",
    lon: 56.27,
    lat: 26.82,
    re: /Qeshm|格什姆|克什姆/i,
    precision: "島嶼層級・自動地名配對",
  },
  {
    name: "阿巴斯港",
    en: "Bandar Abbas",
    lon: 56.27,
    lat: 27.18,
    re: /Bandar Abbas|阿巴斯港|班達阿巴斯/i,
    precision: "城市概略位置・自動地名配對",
  },
  ...events
    .filter((event) => event.type !== "regional")
    .map((event) => ({
      ...event,
      re: new RegExp(aliases[event.id] || event.name, "i"),
    })),
  {
    name: "葉門（國家層級）",
    en: "Yemen",
    lon: 47.1,
    lat: 16.25,
    re: /\bYemen(?:i|is)?\b|\bHouthi(?:s)?\b|葉門|也門|胡塞|青年運動/i,
    precision: "國家層級・由新聞標題自動配對，非事件座標",
    label: [18, 38],
  },
  {
    name: "沙烏地阿拉伯（國家層級）",
    en: "Saudi Arabia",
    lon: 44.5,
    lat: 25.8,
    re: /\bSaudi(?: Arabia|s)?\b|沙烏地|沙特|沙國/i,
    precision: "國家層級・由新聞標題自動配對，非事件座標",
    label: [-132, -24],
  },
  {
    name: "紅海（海域層級）",
    en: "Red Sea",
    lon: 39.7,
    lat: 19.2,
    re: /\bRed Sea\b|紅海|红海/i,
    precision: "海域層級・由新聞標題自動配對，非船舶或攻擊座標",
    label: [-108, 34],
  },
  {
    name: "伊朗（國家層級）",
    en: "Iran",
    lon: 53.8,
    lat: 27.7,
    re: /\bIran(?:ian|ians)?\b|伊朗/i,
    precision: "國家層級・由新聞標題自動配對，非事件座標",
    label: [18, -28],
  },
];

function time(value: string) {
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

function traditionalTerms(value: string) {
  return value
    .replaceAll("也門", "葉門")
    .replaceAll("沙特阿拉伯", "沙烏地阿拉伯")
    .replaceAll("霍爾木茲", "荷姆茲")
    .replaceAll("霍尔木兹", "荷姆茲");
}

async function translateInBrowser(feed: Feed) {
  const pending = feed.articles.filter(
    (article) => article.language === "en" && !article.translatedTitle,
  );
  if (!pending.length) return feed;

  const translated = new Map<string, string>();
  const batches: Article[][] = [];
  for (const article of pending) {
    const batch = batches.at(-1);
    const length = batch?.reduce((sum, item) => sum + item.title.length, 0) || 0;
    if (!batch || batch.length >= 8 || length + article.title.length > 1200) {
      batches.push([article]);
    } else {
      batch.push(article);
    }
  }

  const separator = "\n[|||]\n";
  await Promise.all(batches.map(async (batch) => {
    try {
      const url = new URL("https://clients5.google.com/translate_a/t");
      url.searchParams.set("client", "dict-chrome-ex");
      url.searchParams.set("sl", "en");
      url.searchParams.set("tl", "zh-TW");
      url.searchParams.set("q", batch.map((article) => article.title).join(separator));
      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: { Accept: "application/json" },
      });
      if (!response.ok) return;
      const payload = (await response.json()) as unknown;
      if (!Array.isArray(payload) || typeof payload[0] !== "string") return;
      const parts = payload[0]
        .split(/\s*\[\|\|\|\]\s*/)
        .map((part) => traditionalTerms(part.trim()));
      if (parts.length !== batch.length) return;
      batch.forEach((article, index) => {
        if (/[\u3400-\u9fff]/.test(parts[index])) translated.set(article.id, parts[index]);
      });
    } catch {}
  }));

  if (!translated.size) return feed;
  return {
    ...feed,
    articles: feed.articles.map((article) => {
      const translatedTitle = translated.get(article.id);
      return translatedTitle
        ? { ...article, translatedTitle, translationStatus: "translated" as const }
        : article;
    }),
  };
}

export default function Home() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<MapEvent>(eventsNewestFirst[0]);
  const [tab, setTab] = useState("events");
  const running = useRef(false);
  const userSelected = useRef(false);

  const selectEvent = useCallback((event: MapEvent) => {
    userSelected.current = true;
    setSelected(event);
  }, []);

  const refresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/news", {
        cache: "no-store",
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok) throw new Error("News unavailable");
      let data: Feed = await response.json();
      if (!data.articles.length && data.status !== "live") {
        setFailed(true);
        setFeed((old) =>
          old?.articles.length && old.contentAt &&
              Date.now() - Date.parse(old.contentAt) < 12 * 3_600_000
            ? {
                ...data,
                articles: old.articles,
                status: "stale",
                contentAt: old.contentAt,
              }
            : data,
        );
      } else {
        data = await translateInBrowser(data);
        setFeed(data);
        setFailed(false);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
      running.current = false;
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, refreshIntervalMs);
    const onFocus = () => refresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  const newsPins = useMemo<MapEvent[]>(() => {
    const used = new Set<string>();
    return (feed?.articles || []).flatMap((article) => {
      if (Date.parse(article.publishedAt) < Date.now() - 48 * 3_600_000) return [];
      const searchable = `${article.title} ${article.translatedTitle || ""}`;
      const place = places.find((item) => item.re.test(searchable));
      if (!place || used.has(place.name)) return [];
      used.add(place.name);
      return [
        {
          id: "news-" + place.name,
          name: place.name,
          en: place.en,
          lon: place.lon,
          lat: place.lat,
          date: new Date(Date.parse(article.publishedAt) + 8 * 3_600_000).toISOString().slice(0, 10),
          type: "news",
          kind: "新聞提及・待查核",
          title: article.translatedTitle || article.title,
          summary:
            "此位置由新聞標題中的地名自動配對，只表示報導提到該地；可能涉及外交、背景或其他動態，不代表該處發生攻擊。請閱讀原文確認。",
          source: article.source,
          url: article.url,
          precision:
            ("precision" in place && place.precision) ||
            "城市概略位置・自動地名配對",
          label:
            ("label" in place && place.label) ||
            [18, -28],
        },
      ];
    });
  }, [feed]);

  const mapEventsNewestFirst = useMemo(
    () =>
      [...newsPins, ...events].sort((a, b) =>
        b.date.localeCompare(a.date),
      ),
    [newsPins],
  );

  useEffect(() => {
    if (userSelected.current || !newsPins.length) return;
    const newest = mapEventsNewestFirst[0];
    if (newest && newest.date > selected.date) setSelected(newest);
  }, [mapEventsNewestFirst, newsPins.length, selected.date]);

  useEffect(() => {
    const current = mapEventsNewestFirst.find((event) => event.id === selected.id);
    if (!current) {
      userSelected.current = false;
      setSelected(mapEventsNewestFirst[0]);
      return;
    }
    if (
      current.title !== selected.title || current.date !== selected.date || current.url !== selected.url
    ) {
      setSelected(current);
    }
  }, [mapEventsNewestFirst, selected.date, selected.id, selected.title, selected.url]);

  const feedMessage = busy ? "正在取得公開新聞…"
    : feed?.status === "stale" ? "顯示上次取得的新聞"
    : feed?.status === "empty" ? "近 48 小時無符合條件的報導"
    : failed ? "目前未能取得新報導"
    : feed?.status === "partial" ? "部分來源已取得"
    : feed ? "已取得公開新聞" : "準備讀取";
  const untranslatedCount = feed?.articles.filter((article) =>
    article.language === "en" && !article.translatedTitle).length ?? 0;

  return (
    <div className="site-shell map-site">
      <a href="#map" className="skip-link">
        跳至事件地圖
      </a>
      <header className="masthead">
        <a className="brand" href="/">
          <span className="brand-icon">
            <Radio size={23} />
          </span>
          <span>
            海灣爆報<small>GULF FLASH</small>
          </span>
        </a>
        <OilTicker />
        <div className="masthead-note">
          <span>葉門 · 沙烏地 · 荷姆茲</span>
          <span className="edition">繁體中文</span>
        </div>
      </header>

      <main>
        <div className="page-heading">
          <div>
            <p className="eyebrow">CONFLICT & REGIONAL DEVELOPMENTS</p>
            <h1>戰事，發生在哪裡？</h1>
            <p className="subheading">
              葉門、沙烏地與荷姆茲海峽事件地圖
              <span className="heading-divider">／</span>
              點選標記，查看來源與日期
            </p>
          </div>
          <div className="refresh-area">
            <Button
              className="refresh-button"
              variant="outline"
              onClick={refresh}
              disabled={busy}
            >
              <RefreshCw className={busy ? "spinning" : ""} />
              {busy ? "正在更新新聞與地圖" : "更新新聞與地圖事件"}
            </Button>
            <span>同步更新新聞與自動地圖標記，每 5 分鐘檢查</span>
          </div>
        </div>

        <div className="map-notice">
          <span className="amber-tag">閱讀提醒</span>
          <p>
            標記呈現有日期的事件與報導位置，不表示即時控制區；省區、國家及海峽標記不是確切攻擊座標。
          </p>
        </div>

        <div className="map-workspace">
          <section id="map" className="map-column">
            <ConflictMap
              selected={selected.id}
              onSelect={selectEvent}
              newsPins={newsPins}
            />
            <article className="selected-event" aria-live="polite">
              <div className="selected-top">
                <span className={`event-tag ${selected.type}`}>
                  {selected.kind}
                </span>
                <time dateTime={selected.date}>
                  {selected.date.replaceAll("-", "/")}
                </time>
              </div>
              <div className="selected-location">
                <MapPin size={18} />
                <h2>{selected.name}</h2>
                <span>{selected.en}</span>
              </div>
              <h3>{selected.title}</h3>
              <p>{selected.summary}</p>
              <div className="selected-footer">
                <span>
                  <LocateFixed size={14} />
                  {selected.precision}
                </span>
                <a
                  href={selected.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {selected.source}
                  <ArrowUpRight size={16} />
                </a>
              </div>
            </article>
          </section>

          <aside className="event-sidebar">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList variant="line" className="tabs-row">
                <TabsTrigger value="events">
                  <MapPin size={16} />
                  地圖事件 <span className="tab-count">{mapEventsNewestFirst.length}</span>
                </TabsTrigger>
                <TabsTrigger value="news">
                  <Radio size={16} />
                  自動新聞
                </TabsTrigger>
              </TabsList>

              <TabsContent value="events">
                <div className="sidebar-intro">
                  <span>
                    <FileCheck2 size={14} />
                    人工查核＋自動定位
                  </span>
                  <span>最新在前</span>
                </div>
                <p className="feed-explanation">
                  最新人工查核事件 {eventsNewestFirst[0].date}。紫色標記為新聞自動定位、尚待查核。
                </p>
                <div className="event-list">
                  {mapEventsNewestFirst.map((event) => (
                    <button
                      key={event.id}
                      onClick={() => selectEvent(event)}
                      className={`event-row ${selected.id === event.id ? "active" : ""}`}
                    >
                      <span className={`list-dot ${event.type}`} />
                      <span>
                        <span className="event-row-meta">
                          <strong>{event.name}</strong>
                          <time>{event.date.slice(5).replace("-", "/")}</time>
                        </span>
                        <span className="event-row-title">{event.title}</span>
                        <span className="event-row-source">
                          {event.source} · {event.precision.split("・")[0]}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
                <div className="sidebar-note">
                  <Clock3 size={18} />
                  <p>
                    {events.length} 筆人工查核事件會保留；另有 {newsPins.length} 筆最新新聞自動定位，隨新聞更新。
                  </p>
                </div>
              </TabsContent>

              <TabsContent value="news">
                <div className="feed-status" role="status">
                  <span>{feedMessage}</span>
                </div>
                {feed?.checkedAt ? (
                  <p className="feed-explanation">
                    最近檢查來源 {time(feed.checkedAt)}（台北）
                  </p>
                ) : null}
                <p className="feed-explanation">
                  機器翻譯附英文原文。
                  {untranslatedCount > 0 && `目前有 ${untranslatedCount} 則先顯示英文原文。`}
                </p>

                {feed?.articles.length ? (
                  feed.articles.map((article) => {
                    const pin = newsPins.find((item) => item.url === article.url);
                    return (
                      <article className="auto-news-item" key={article.id}>
                        <div className="article-meta">
                          <span className="source-label">{article.source}</span>
                          <time>發布 {time(article.publishedAt).slice(5)}</time>
                        </div>
                        <a
                          className="article-title"
                          href={article.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <span className="title-copy">
                            <span>
                              {article.translatedTitle || article.title}
                            </span>
                            {article.translatedTitle ? (
                              <small lang="en">{article.title}</small>
                            ) : null}
                          </span>
                          <ArrowUpRight size={16} />
                        </a>
                        <div className="article-foot">
                          <span>
                            {article.language === "zh"
                              ? "中文原文"
                              : article.translationStatus === "translated"
                                ? "機器翻譯 · 附英文原文"
                                : "英文原文 · 翻譯暫不可用"}
                          </span>
                          {article.updatedAt && <span>來源更新 {time(article.updatedAt).slice(5)}</span>}
                          {pin ? (
                            <button
                              className="locate-news"
                              onClick={() => selectEvent(pin)}
                            >
                              <MapPin size={13} />
                              {pin.name} · 在地圖查看
                            </button>
                          ) : (
                            <span>未標示位置</span>
                          )}
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <div className="empty-feed">
                    <Radio size={26} />
                    <h3>{busy ? "取得新聞中" : "暫無可顯示的新報導"}</h3>
                    <p>
                      {busy
                        ? "報導取得與翻譯後會出現在這裡。"
                        : "可能沒有符合條件的報導，或來源暫時無法讀取。可先查看有日期的地圖事件。"}
                    </p>
                  </div>
                )}
                {(failed || feed?.status === "stale") && feed?.contentAt ? (
                  <p className="notice">這批報導取得於 {time(feed.contentAt)}（台北）。</p>
                ) : null}
                <div className="source-health">
                  {feed?.sources.map((source) => (
                    <div key={source.name}>
                      <span>{source.name}</span>
                      <span>
                        {source.status === "articles" ? `${source.count} 則符合條件`
                          : source.status === "empty" ? "可讀取 · 暫無符合報導"
                          : "來源暫不可用"}
                      </span>
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          </aside>
        </div>

        <div className="methodology">
          <h2>如何判讀這張地圖</h2>
          <p>
            底圖呈現概略地理位置。人工查核事件附來源與位置精度；紫色空心標記由最近 48 小時新聞標題中的地名產生。新聞來自公開 RSS 與限定媒體的新聞索引，保留原文與發布時間。來源提供更新時間時才會顯示。
          </p>
        </div>

        <footer>
          <span className="footer-brand">
            海灣爆報 <span>／</span> GULF FLASH
          </span>
          <p>
            「葉門」不等同於胡塞武裝 · 公開資料與機器翻譯可能有延遲或誤差，以原始來源為準
          </p>
        </footer>
      </main>
    </div>
  );
}
