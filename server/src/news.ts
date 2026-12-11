import Parser from "rss-parser";
import { createHash } from "node:crypto";
import type { Category } from "./logic.js";
export const sources: { name: string; category: Category; url: string }[] = [
  {
    name: "Ars Technica",
    category: "technology",
    url: "https://feeds.arstechnica.com/arstechnica/technology-lab",
  },
  {
    name: "Ars Technica",
    category: "games",
    url: "https://feeds.arstechnica.com/arstechnica/gaming",
  },
  {
    name: "NASA",
    category: "science",
    url: "https://www.nasa.gov/news-release/feed/",
  },
  {
    name: "BBC World",
    category: "world",
    url: "https://feeds.bbci.co.uk/news/world/rss.xml",
  },
];
export type Article = {
  image?: string;
  id: string;
  title: string;
  url: string;
  published: string;
  category: Category;
  source: string;
};
export type FeedResult = {
  articles: Article[];
  statuses: {
    source: string;
    category: Category;
    ok: boolean;
    message: string;
  }[];
  fetchedAt: string;
};
const parser = new Parser();
let cache: FeedResult | undefined,
  expires = 0,
  pending: Promise<FeedResult> | undefined;
export function clearCache() {
  cache = undefined;
  expires = 0;
}
export async function news(): Promise<FeedResult> {
  if (cache && Date.now() < expires) return cache;
  if (pending) return pending;
  pending = load();
  try {
    cache = await pending;
    expires = Date.now() + (cache.articles.length ? 600000 : 30000);
    return cache;
  } finally {
    pending = undefined;
  }
}
async function load(): Promise<FeedResult> {
  const results = await Promise.all(
    sources.map(async (s) => {
      try {
        if (process.env.RSS_OFFLINE === "1")
          throw Error("Офлайн-проверка: RSS отключены");
        const response = await fetch(s.url, {
          signal: AbortSignal.timeout(8000),
          headers: { "User-Agent": "MyDay/1.0 RSS Reader" },
        });
        if (!response.ok) throw Error(`HTTP ${response.status}`);
        const reader = response.body?.getReader();
        if (!reader) throw Error("Пустой ответ");
        let size = 0;
        const chunks: Uint8Array[] = [];
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 2000000) {
            await reader.cancel();
            throw Error("RSS превышает 2 МБ");
          }
          chunks.push(value);
        }
        const feed = await parser.parseString(
          Buffer.concat(chunks).toString("utf8"),
        );
        const articles: Article[] = feed.items.slice(0, 40).flatMap((item) => {
          if (
            !item.title ||
            !item.link ||
            !item.isoDate ||
            isNaN(Date.parse(item.isoDate))
          )
            return [];
          let url: URL;
          try {
            url = new URL(item.link);
          } catch {
            return [];
          }
          if (!["http:", "https:"].includes(url.protocol)) return [];
          return [
            {
              id: createHash("sha256").update(url.href).digest("hex"),
              title: item.title.slice(0, 500),
              url: url.href,
              published: new Date(item.isoDate).toISOString(),
              category: s.category,
              source: s.name,
              image: feedImage(
                item.enclosure?.url,
                item["content:encoded"] ?? item.content,
              ),
            },
          ];
        });
        if (!articles.length)
          throw Error("Нет записей с корректной ссылкой и датой");
        return {
          articles,
          status: {
            source: s.name,
            category: s.category,
            ok: true,
            message: `${articles.length} записей`,
          },
        };
      } catch (e) {
        return {
          articles: [],
          status: {
            source: s.name,
            category: s.category,
            ok: false,
            message: e instanceof Error ? e.message : "Ошибка RSS",
          },
        };
      }
    }),
  );
  return {
    articles: [
      ...new Map(
        results.flatMap((r) => r.articles).map((a) => [a.id, a]),
      ).values(),
    ],
    statuses: results.map((r) => r.status),
    fetchedAt: new Date().toISOString(),
  };
}

// Only return publisher-provided image URLs. Never render RSS HTML.
export function feedImage(
  enclosure: unknown,
  content: unknown,
): string | undefined {
  const candidates = [
    enclosure,
    typeof content === "string"
      ? content.match(/<img\b[^>]*?\ssrc=["']([^"']+)["']/i)?.[1]
      : undefined,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    try {
      const url = new URL(candidate.replaceAll("&amp;", "&"));
      if (url.protocol === "https:" && !url.username && !url.password)
        return url.href;
    } catch {
      /* Ignore invalid feed media. */
    }
  }
  return undefined;
}
