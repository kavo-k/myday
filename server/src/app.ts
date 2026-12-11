import { safeError } from "./config.js";
import express from "express";
import { z } from "zod";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db, userId } from "./db.js";
import {
  age,
  categories,
  localDate,
  validDate,
  zodiac,
  score,
} from "./logic.js";
import { news } from "./news.js";
import { adaptation, rate, resetAdaptation } from "./adaptation.js";
export const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  const host = req.hostname;
  if (!["localhost", "127.0.0.1", "[::1]", "::1"].includes(host))
    return res.status(403).json({ error: "Только локальный доступ" });
  const origin = req.get("origin");
  if (
    origin &&
    ![
      "http://127.0.0.1:5173",
      "http://localhost:5173",
      `http://127.0.0.1:${process.env.PORT ?? 3001}`,
      `http://localhost:${process.env.PORT ?? 3001}`,
    ].includes(origin)
  )
    return res.status(403).json({ error: "Недопустимый источник запроса" });
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.path.startsWith("/api")) res.setHeader("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "32kb" }));
const date = z.string().refine(validDate, "Некорректная дата (1900–2199)");
const title = z.string().trim().min(1, "Введите название").max(120);
const eventSchema = z.object({
  title,
  date,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Некорректное время"),
});
const id = (value: unknown) => z.string().min(1).max(100).parse(value);
app.get("/api/state", async (_req, res) => {
  const [user, events, habits, learning] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId } }),
    db.event.findMany({
      where: { userId },
      orderBy: [{ date: "asc" }, { time: "asc" }],
    }),
    db.habit.findMany({ where: { userId }, include: { completions: true } }),
    adaptation(),
  ]);
  res.json({
    profile: {
      ...user,
      interests: JSON.parse(user.interests) as string[],
      age: user.birthday ? age(user.birthday, localDate()) : null,
      zodiac: user.birthday ? zodiac(user.birthday) : null,
    },
    events,
    habits,
    ...learning,
  });
});
app.put("/api/profile", async (req, res) => {
  const p = z
    .object({
      name: title,
      birthday: date.refine(
        (d) => d <= localDate(),
        "Дата рождения не может быть в будущем",
      ),
      interests: z.array(z.enum(categories)).max(4),
    })
    .parse(req.body);
  await db.user.update({
    where: { id: userId },
    data: { ...p, interests: JSON.stringify([...new Set(p.interests)]) },
  });
  res.json({ ok: true });
});
app.post("/api/events", async (req, res) =>
  res.status(201).json(
    await db.event.create({
      data: { ...eventSchema.parse(req.body), userId },
    }),
  ),
);
app.put("/api/events/:id", async (req, res) =>
  res.json(
    await db.event.update({
      where: { id: id(req.params.id), userId },
      data: eventSchema.parse(req.body),
    }),
  ),
);
app.delete("/api/events/:id", async (req, res) => {
  await db.event.delete({ where: { id: id(req.params.id), userId } });
  res.json({ ok: true });
});
app.post("/api/habits", async (req, res) =>
  res.status(201).json(
    await db.habit.create({
      data: { name: z.object({ name: title }).parse(req.body).name, userId },
    }),
  ),
);
app.put("/api/habits/:id", async (req, res) =>
  res.json(
    await db.habit.update({
      where: { id: id(req.params.id), userId },
      data: z.object({ name: title }).parse(req.body),
    }),
  ),
);
app.delete("/api/habits/:id", async (req, res) => {
  await db.habit.delete({ where: { id: id(req.params.id), userId } });
  res.json({ ok: true });
});
app.put("/api/habits/:id/completion", async (req, res) => {
  const habitId = id(req.params.id);
  const p = z.object({ date, done: z.boolean() }).parse(req.body);
  await db.habit.findUniqueOrThrow({ where: { id: habitId, userId } });
  if (p.done)
    await db.completion.upsert({
      where: { habitId_date: { habitId, date: p.date } },
      create: { habitId, date: p.date },
      update: {},
    });
  else await db.completion.deleteMany({ where: { habitId, date: p.date } });
  res.json({ ok: true });
});
app.get("/api/news", async (_req, res) => {
  const [feed, user, a] = await Promise.all([
    news(),
    db.user.findUniqueOrThrow({ where: { id: userId } }),
    adaptation(),
  ]);
  res.json({
    ...feed,
    articles: feed.articles
      .map((article) => ({
        ...article,
        score: score(
          article.category,
          article.published,
          JSON.parse(user.interests) as string[],
          a.weights,
        ),
      }))
      .sort(
        (a, b) =>
          b.score.total - a.score.total ||
          b.published.localeCompare(a.published),
      ),
  });
});
app.put("/api/ratings/:id", async (req, res) => {
  const articleId = id(req.params.id);
  const { value } = z
    .object({ value: z.union([z.literal(-1), z.literal(1)]) })
    .parse(req.body);
  const article = (await news()).articles.find((a) => a.id === articleId);
  if (!article)
    return res
      .status(404)
      .json({ error: "Новость больше не в кэше. Обновите подборку." });
  res.json(await rate(articleId, article.category, value));
});
app.delete("/api/adaptation", async (_req, res) =>
  res.json(await resetAdaptation()),
);
app.use("/api", (_req, res) =>
  res.status(404).json({ error: "Маршрут не найден" }),
);
const client = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../client/dist",
);
app.use(express.static(client));
app.get("/{*path}", (_req, res) =>
  res.sendFile(path.join(client, "index.html")),
);
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (err instanceof z.ZodError)
      return res
        .status(400)
        .json({ error: err.issues.map((i) => i.message).join("; ") });
    if (err && typeof err === "object" && "code" in err && err.code === "P2025")
      return res.status(404).json({ error: "Запись не найдена" });
    if (err instanceof SyntaxError)
      return res.status(400).json({ error: "Некорректный JSON" });
    console.error(safeError(err));
    res.status(500).json({
      error: "Не удалось сохранить или загрузить данные. Попробуйте ещё раз.",
    });
  },
);
