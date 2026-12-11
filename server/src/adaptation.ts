import { db, userId } from "./db.js";
import { categories, weight } from "./logic.js";
export async function adaptation() {
  const [rows, ratings, history] = await Promise.all([
    db.weight.findMany({ where: { userId } }),
    db.rating.findMany({ where: { userId } }),
    db.ratingChange.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  return {
    weights: Object.fromEntries(
      categories.map((c) => [
        c,
        rows.find((r) => r.category === c)?.value ?? 0,
      ]),
    ),
    ratings: Object.fromEntries(ratings.map((r) => [r.articleId, r.value])),
    history,
  };
}
export async function rate(articleId: string, category: string, value: number) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const old = await tx.rating.findUnique({
      where: { userId_articleId: { userId, articleId } },
    });
    if (old?.value === value) return;
    await tx.rating.upsert({
      where: { userId_articleId: { userId, articleId } },
      create: { userId, articleId, category, value },
      update: { value },
    });
    const ratings = await tx.rating.findMany({ where: { userId, category } });
    await tx.weight.upsert({
      where: { userId_category: { userId, category } },
      create: { userId, category, value: weight(ratings.map((r) => r.value)) },
      update: { value: weight(ratings.map((r) => r.value)) },
    });
    await tx.ratingChange.create({
      data: { userId, articleId, category, previous: old?.value ?? 0, value },
    });
  });
  return adaptation();
}
export async function resetAdaptation() {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    await tx.rating.deleteMany({ where: { userId } });
    await tx.weight.deleteMany({ where: { userId } });
    await tx.ratingChange.deleteMany({ where: { userId } });
  });
  return adaptation();
}
