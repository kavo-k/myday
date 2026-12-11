import { test } from "node:test";
import assert from "node:assert/strict";
import { createTestDatabase } from "./database.js";
import type { State } from "../../client/src/api.js";
test("PostgreSQL/API: CRUD, валидация, даты, перезапуск, оценки и сброс", async () => {
  const fixture = await createTestDatabase();
  process.env.POSTGRES_DATABASE_URL = fixture.url;
  process.env.NODE_ENV = "test";
  const { db, initialize, userId } = await import("../src/db.js");
  const { app } = await import("../src/app.js");
  const { rate, adaptation, resetAdaptation } =
    await import("../src/adaptation.js");
  await initialize();
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  async function request(url: string, method = "GET", body?: unknown) {
    return fetch(base + url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  try {
    assert.equal((await adaptation()).weights.games, 0);
    for (const birthday of ["2199-01-01", "2025-02-29"])
      assert.equal(
        (
          await request("/profile", "PUT", {
            name: "Тест",
            birthday,
            interests: [],
          })
        ).status,
        400,
      );
    assert.equal(
      (
        await request("/profile", "PUT", {
          name: "Тест",
          birthday: "2000-03-21",
          interests: ["science"],
        })
      ).status,
      200,
    );
    const habit = (await (
      await request("/habits", "POST", { name: "Чтение" })
    ).json()) as { id: string };
    assert.equal(
      (await request(`/habits/${habit.id}`, "PUT", { name: "Книга" })).status,
      200,
    );
    for (const date of ["2026-12-10", "2026-12-11", "2026-12-11"])
      await request(`/habits/${habit.id}/completion`, "PUT", {
        date,
        done: true,
      });
    assert.equal(
      (
        await request(`/habits/${habit.id}/completion`, "PUT", {
          date: "2026-02-30",
          done: true,
        })
      ).status,
      400,
    );
    const event = (await (
      await request("/events", "POST", {
        title: "Встреча",
        date: "2026-12-11",
        time: "09:15",
      })
    ).json()) as { id: string };
    assert.equal(
      (
        await request(`/events/${event.id}`, "PUT", {
          title: "Звонок",
          date: "2026-12-12",
          time: "10:30",
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await request("/events", "POST", {
          title: "Bad",
          date: "2026-12-11",
          time: "25:00",
        })
      ).status,
      400,
    );
    await db.$disconnect();
    const state = (await (await request("/state")).json()) as State;
    assert.equal(state.profile.name, "Тест");
    assert.equal(state.habits[0].completions.length, 2);
    assert.equal(state.events[0].date, "2026-12-12");
    const timeBeforeRating = Date.now();
    await rate("a", "games", 1);
    await rate("a", "games", 1);
    assert.equal((await adaptation()).weights.games, 1);
    const savedHistory = (await adaptation()).history;
    assert.equal(savedHistory.length, 1);
    const createdAt = savedHistory[0].createdAt.getTime();
    assert.ok(
      createdAt >= timeBeforeRating - 1000 && createdAt <= Date.now() + 1000,
      "Prisma history timestamps must represent UTC instants",
    );
    const savedRating = await db.rating.findUniqueOrThrow({
      where: { userId_articleId: { userId, articleId: "a" } },
    });
    assert.ok(
      savedRating.updatedAt.getTime() >= timeBeforeRating - 1000 &&
        savedRating.updatedAt.getTime() <= Date.now() + 1000,
    );
    await rate("a", "games", -1);
    assert.equal((await adaptation()).weights.games, -1);
    assert.equal((await adaptation()).history.length, 2);
    for (let i = 0; i < 8; i++) await rate(`b${i}`, "games", 1);
    assert.equal((await adaptation()).weights.games, 5);
    await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        rate("parallel" + i, "science", i < 4 ? 1 : -1),
      ),
    );
    assert.equal((await adaptation()).weights.science, 0);
    await Promise.all([resetAdaptation(), rate("race", "world", 1)]);
    const actual = await db.rating.findMany({
      where: { userId, category: "world" },
    });
    assert.equal(
      (await adaptation()).weights.world,
      actual.reduce((n, r) => n + r.value, 0),
    );
    const reset = await resetAdaptation();
    assert.equal(reset.weights.games, 0);
    assert.deepEqual(reset.ratings, {});
    assert.equal(reset.history.length, 0);
    assert.equal(await db.habit.count({ where: { userId } }), 1);
    assert.equal(
      (await db.user.findUniqueOrThrow({ where: { id: userId } })).name,
      "Тест",
    );
    assert.equal(
      (await request("/ratings/forged", "PUT", { value: 99 })).status,
      400,
    );
    await request(`/habits/${habit.id}/completion`, "PUT", {
      date: "2026-12-10",
      done: false,
    });
    assert.equal(await db.completion.count(), 1);
    await request(`/habits/${habit.id}`, "DELETE");
    assert.equal(await db.completion.count(), 0);
    await request(`/events/${event.id}`, "DELETE");
    assert.equal(await db.event.count(), 0);
    assert.equal(
      (
        await fetch(base + "/state", {
          headers: { Origin: "https://example.com" },
        })
      ).status,
      403,
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
    await db.$disconnect();
    await fixture.cleanup();
  }
});
