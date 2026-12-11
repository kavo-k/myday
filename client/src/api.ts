export const labels = {
  technology: "Технологии",
  games: "Игры",
  science: "Наука",
  world: "Мир",
};
export type Category = keyof typeof labels;
export type Profile = {
  name: string;
  birthday: string | null;
  interests: Category[];
  age: number | null;
  zodiac: string | null;
};
export type EventItem = {
  id: string;
  title: string;
  date: string;
  time: string;
};
export type Habit = {
  id: string;
  name: string;
  completions: { date: string }[];
};
export type State = {
  profile: Profile;
  events: EventItem[];
  habits: Habit[];
  weights: Record<Category, number>;
  ratings: Record<string, number>;
  history: {
    id: string;
    category: Category;
    previous: number;
    value: number;
    createdAt: string;
  }[];
};
export type Article = {
  image?: string;
  id: string;
  title: string;
  source: string;
  url: string;
  published: string;
  category: Category;
  score: {
    total: number;
    interest: number;
    adaptation: number;
    freshness: number;
  };
};
export type News = {
  articles: Article[];
  statuses: {
    source: string;
    category: Category;
    ok: boolean;
    message: string;
  }[];
  fetchedAt: string;
};
export async function api<T>(
  url: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const r = await fetch(`/api${url}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) {
    const e = (await r
      .json()
      .catch(() => ({ error: "Сервер недоступен" }))) as { error: string };
    throw Error(e.error || "Ошибка запроса");
  }
  return r.json() as Promise<T>;
}
