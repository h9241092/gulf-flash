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

const eventsNewestFirst = [...events].sort((a, b) =>
  b.date.localeCompare(a.date),
);
const refreshIntervalMs = 5 * 60 * 1000;

type Article = {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  language: "zh" | "en";
  translatedTitle?: string;
  translationStatus: "original" | "translated" | "unavailable";
};

type Feed = {
  articles: Article[];
  checkedAt: string;
  status: string;
  sources: { name: string; ok: boolean; count: number }[];
};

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
  for (const batch of batches) {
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
      if (!response.ok) continue;
      const payload = (await response.json()) as unknown;
      if (!Array.isArray(payload) || typeof payload[0] !== "string") continue;
      const parts = payload[0]
        .split(/\s*\[\|\|\|\]\s*/)
        .map((part) => traditionalTerms(part.trim()));
      if (parts.length !== batch.length) continue;
      batch.forEach((article, index) => {
        if (parts[index]) translated.set(article.id, parts[index]);
      });
    } catch {}
  }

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
      const response = await fetch(`/api/news?fresh=${Date.now()}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok) throw new Error("News unavailable");
      let data: Feed = await response.json();
      if (data.status === "unavailable") {
        setFailed(true);
        setFeed((old) =>
          old
            ? {
                ...old,
                status: data.status,
                sources: data.sources,
                checkedAt: data.checkedAt,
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
          date: article.publishedAt.slice(0, 10),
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
          label: [18, -28],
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
              {busy ? "正在更新與翻譯" : "更新新聞"}
            </Button>
            <span>頁面開啟或返回時更新，每 5 分鐘檢查</span>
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
                  人工查核事件與可辨識地名的最新新聞一起顯示；紫色項目為自動定位、尚待查核。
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
                  <span>
                    {busy
                      ? "正在取得並翻譯公開新聞…"
                      : failed
                        ? "來源暫時無法更新"
                        : feed?.status === "partial"
                          ? "部分來源已更新"
                          : feed
                            ? "已取得公開新聞"
                            : "準備讀取"}
                  </span>
                </div>
                {feed?.checkedAt ? (
                  <p className="feed-explanation">
                    最近檢查 {time(feed.checkedAt)}（台北）
                  </p>
                ) : null}
                <p className="feed-explanation">
                  英文標題會自動翻成繁體中文並保留原文；自動收錄與機器翻譯尚未獨立查核。
                </p>

                {feed?.articles.length ? (
                  feed.articles.map((article) => {
                    const pin = newsPins.find((item) => item.url === article.url);
                    return (
                      <article className="auto-news-item" key={article.id}>
                        <div className="article-meta">
                          <span className="source-label">{article.source}</span>
                          <time>{time(article.publishedAt).slice(5)}</time>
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
                {failed && feed?.articles.length ? (
                  <p className="notice">保留上次取得的內容，請留意報導日期。</p>
                ) : null}
                <div className="source-health">
                  {(feed?.sources || [
                    { name: "中文新聞索引", ok: false, count: 0 },
                    { name: "葉門國際新聞", ok: false, count: 0 },
                    { name: "荷姆茲國際新聞", ok: false, count: 0 },
                  ]).map((source) => (
                    <div key={source.name}>
                      <span>{source.name}</span>
                      <span>
                        {feed
                          ? source.ok
                            ? `可讀取 · ${source.count} 則`
                            : "暫不可用"
                          : failed
                            ? "暫不可用"
                            : "檢查中"}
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
            底圖是地理參考，不呈現前線或控制區。紅色、藍色與橘色標記來自公開報導／聯合國聲明，位置精度逐筆標註；虛線圈是國家或省區層級通報。紫色空心標記由新報導標題的地名配對產生，不是已確認戰事。自動新聞透過公開新聞 RSS 與新聞搜尋索引，限定 Reuters、AP、BBC、中央社、中央廣播電臺、公視、DW、France 24、Al Jazeera、The Guardian 及聯合國等來源；英文標題經公開機器翻譯服務轉為繁體中文，並保留原文與發布時間。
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
