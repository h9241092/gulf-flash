export type Article = {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  updatedAt: string | null;
  language: "zh" | "en";
  translatedTitle?: string;
  translationStatus: "original" | "translated" | "unavailable";
};

export type SourceState = "articles" | "empty" | "unavailable";

export type NewsFeed = {
  articles: Article[];
  checkedAt: string;
  contentAt: string | null;
  status: "live" | "partial" | "unavailable" | "empty" | "stale";
  sources: { name: string; status: SourceState; count: number }[];
};
