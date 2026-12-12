import pg from "pg";
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { createTestDatabase } from "../server/test/database.ts";
import assert from "node:assert/strict";
const fixture = await createTestDatabase();
const env = {
  ...process.env,
  POSTGRES_DATABASE_URL: fixture.url,
  NODE_ENV: "test",
  PORT: "3002",
  RSS_OFFLINE: "1",
};
let server;
async function start() {
  server = spawn(process.execPath, ["dist/index.js"], {
    cwd: path.resolve("server"),
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (d) => {
      if (String(d).includes("MyDay:")) resolve();
    });
    server.stderr.on("data", (d) => process.stderr.write(d));
    server.once("exit", (c) => reject(Error(`server exited ${c}`)));
    setTimeout(() => reject(Error("server startup timeout")), 15000).unref();
  });
}
async function stop() {
  if (server && server.exitCode === null) {
    const exited = new Promise((r) => server.once("exit", r));
    server.kill();
    await exited;
  }
}
let browser;
try {
  await start();
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "msedge",
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:3002");
  await page.getByRole("button", { name: "Заполнить профиль" }).waitFor();
  await mkdir("docs/screenshots", { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({
    path: "docs/screenshots/reference-welcome.png",
    fullPage: false,
  });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.getByRole("button", { name: "Заполнить профиль" }).click();
  await page.getByLabel("Как вас зовут").fill("Алексей");
  await page.getByLabel("Дата рождения").fill("1994-06-15");
  await page.getByLabel("Наука", { exact: true }).check();
  await page.getByRole("button", { name: "Сохранить профиль" }).click();
  await page.getByText("Возраст:").waitFor();
  await page.getByRole("button", { name: "Привычки", exact: true }).click();
  await page.getByRole("button", { name: "Создать привычку" }).click();
  await page.getByLabel("Название", { exact: true }).fill("Читать 20 минут");
  await page.getByRole("button", { name: "Сохранить привычку" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByLabel("Выбранная дата").fill("2026-12-11");
  await page
    .getByRole("button", { name: "Выполнение: Читать 20 минут" })
    .click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('[aria-label="Выполнение: Читать 20 минут"]')
        ?.getAttribute("aria-pressed") === "true",
  );
  const checkCenter = await page
    .getByRole("button", { name: "Выполнение: Читать 20 минут" })
    .evaluate((button) => {
      const b = button.getBoundingClientRect(),
        s = button.querySelector("svg").getBoundingClientRect();
      return {
        x: Math.abs(b.x + b.width / 2 - s.x - s.width / 2),
        y: Math.abs(b.y + b.height / 2 - s.y - s.height / 2),
      };
    });
  assert.ok(
    checkCenter.x < 1 && checkCenter.y < 1,
    "Check icon is centered in its button",
  );
  assert.equal(
    await page.getByText("Локальный профиль", { exact: true }).count(),
    0,
  );
  await page.reload();
  await page.getByRole("button", { name: "Привычки", exact: true }).click();
  await page.getByLabel("Выбранная дата").fill("2026-12-11");
  assert.equal(
    await page
      .getByRole("button", { name: "Выполнение: Читать 20 минут" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await page.getByLabel("Выбранная дата").fill("2026-12-12");
  assert.equal(
    await page
      .getByRole("button", { name: "Выполнение: Читать 20 минут" })
      .getAttribute("aria-pressed"),
    "false",
  );
  await page.getByRole("button", { name: "Календарь", exact: true }).click();
  await page.getByRole("button", { name: "Добавить событие" }).click();
  await page.getByLabel("Название", { exact: true }).fill("Прогулка");
  await page.getByLabel("Время", { exact: true }).fill("18:30");
  await page.getByRole("button", { name: "Сохранить событие" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByText("Прогулка", { exact: true }).waitFor();
  const seed = new pg.Client({ connectionString: fixture.url });
  await seed.connect();
  const testSchema = new URL(fixture.url).searchParams.get("schema");
  if (!/^myday_test_[a-f0-9]{32}$/.test(testSchema))
    throw Error("Unsafe fixture schema");
  try {
    await seed.query('SET search_path TO "' + testSchema + '"');
    await seed.query(
      'INSERT INTO "Rating" ("userId","articleId","category","value","updatedAt") VALUES ($1,$2,$3,$4,$5)',
      [
        "local-user",
        "persistence-fixture",
        "world",
        1,
        "2026-12-11T12:00:00.000Z",
      ],
    );
    await seed.query(
      'INSERT INTO "Weight" ("userId","category","value") VALUES ($1,$2,$3)',
      ["local-user", "world", 1],
    );
    await seed.query(
      'INSERT INTO "RatingChange" ("id","userId","articleId","category","previous","value","createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [
        "persistence-history",
        "local-user",
        "persistence-fixture",
        "world",
        0,
        1,
        "2026-12-11T12:00:00.000Z",
      ],
    );
  } finally {
    await seed.end();
  }
  const beforeRestart = await (
    await page.request.get("http://127.0.0.1:3002/api/state")
  ).json();
  await stop();
  await start();
  const afterRestart = await (
    await page.request.get("http://127.0.0.1:3002/api/state")
  ).json();
  assert.deepEqual(afterRestart, beforeRestart);
  assert.equal(afterRestart.ratings["persistence-fixture"], 1);
  assert.equal(afterRestart.weights.world, 1);
  assert.equal(afterRestart.history[0].createdAt, "2026-12-11T12:00:00.000Z");
  console.log(
    "PASS PostgreSQL process restart: profile, habit completions, events, rating, weight and timestamp history",
  );
  await page.reload();
  await page.getByRole("button", { name: "Календарь", exact: true }).click();
  await page.getByLabel("Выбранная дата").fill("2026-12-12");
  await page.getByText("Прогулка", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Обзор", exact: true }).click();
  await page
    .getByRole("button", { name: "Вытянуть карту", exact: true })
    .click();
  await page.getByRole("button", { name: "Вытянуть ещё раз" }).waitFor();
  await page.getByRole("button", { name: "Бросить кубик" }).click();
  await page.getByText(/Выпало [1-6] из 6/).waitFor();
  await page.getByRole("button", { name: "Переключить тему" }).click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  await page.reload();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  await page.getByRole("button", { name: "Переключить тему" }).click();
  await page.getByText("Новости недоступны").waitFor();
  await page.getByRole("button", { name: "Повторить загрузку" }).click();
  await page.getByLabel("Деморежим").check();
  await page
    .getByText("Демонстрационные примеры — не реальные новости")
    .waitFor();
  if (process.env.CHECK_LIVE_NEWS === "1") {
    await stop();
    env.RSS_OFFLINE = "0";
    await start();
    await page.reload();
    await page.getByRole("button", { name: "Новости", exact: true }).click();
    await page.locator(".news-card").first().waitFor({ timeout: 20000 });
    const feed = await (
      await page.request.get("http://127.0.0.1:3002/api/news")
    ).json();
    assert.ok(feed.articles.length > 0);
    const first = feed.articles[0];
    const beforeRating = await (
      await page.request.get("http://127.0.0.1:3002/api/state")
    ).json();
    const expectedWeight = Math.min(
      5,
      beforeRating.weights[first.category] + 1,
    );
    await page
      .locator(".news-card")
      .first()
      .getByRole("button", { name: "+ Интересно", exact: true })
      .click();
    await page.waitForFunction(
      () => document.querySelector(".save-status")?.textContent === "Сохранено",
    );
    let state = await (
      await page.request.get("http://127.0.0.1:3002/api/state")
    ).json();
    assert.equal(state.weights[first.category], expectedWeight);
    assert.equal(state.ratings[first.id], 1);
    let ranked = await (
      await page.request.get("http://127.0.0.1:3002/api/news")
    ).json();
    assert.equal(
      ranked.articles.find((a) => a.id === first.id).score.adaptation,
      expectedWeight,
    );
    const link = page.locator(".news-card a").first();
    assert.match(await link.getAttribute("href"), /^https?:\/\//);
    assert.equal(await link.getAttribute("target"), "_blank");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Сбросить адаптацию" }).click();
    await page.waitForFunction(
      () => document.querySelector(".save-status")?.textContent === "Сохранено",
    );
    state = await (
      await page.request.get("http://127.0.0.1:3002/api/state")
    ).json();
    assert.deepEqual(state.ratings, {});
    assert.equal(state.weights[first.category], 0);
    console.log(
      "PASS: live RSS",
      feed.articles.length,
      "articles; browser rating, score recalculation and reset",
    );
    await page.getByRole("button", { name: "Обзор", exact: true }).click();
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await mkdir("docs/screenshots", { recursive: true });
  await page.screenshot({
    path: "docs/screenshots/desktop.png",
    fullPage: true,
  });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
      `overflow ${width}`,
    );
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    await page.getByRole("heading", { name: "Ваш профиль" }).waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
      `settings overflow ${width}`,
    );
    await page.getByRole("button", { name: "Обзор", exact: true }).click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "docs/screenshots/mobile.png",
    fullPage: true,
  });

  // Check every section and both palettes at desktop, tablet and phone widths.
  for (const theme of ["light", "dark"]) {
    if ((await page.locator("html").getAttribute("data-theme")) !== theme)
      await page.getByRole("button", { name: "Переключить тему" }).click();
    const palette = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement);
      return Object.fromEntries(
        [
          "background",
          "surface",
          "surface-subtle",
          "text-primary",
          "text-secondary",
          "accent",
          "accent-contrast",
        ].map((k) => [k, css.getPropertyValue("--" + k).trim()]),
      );
    });
    const luminance = (hex) => {
      const rgb = hex
        .replace("#", "")
        .match(/../g)
        .map((x) => parseInt(x, 16) / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    };
    for (const [fg, bg] of [
      ["text-primary", "surface"],
      ["text-secondary", "surface"],
      ["text-secondary", "background"],
      ["text-secondary", "surface-subtle"],
      ["accent-contrast", "accent"],
    ]) {
      const a = luminance(palette[fg]),
        b = luminance(palette[bg]);
      assert.ok(
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
        theme + " contrast " + fg + "/" + bg,
      );
    }
    for (const width of [1440, 1280, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 960 });
      for (const section of [
        "Обзор",
        "Календарь",
        "Привычки",
        "Новости",
        "Настройки",
      ]) {
        await page
          .getByRole("navigation", { name: "Разделы" })
          .getByRole("button", { name: section, exact: true })
          .click();
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
          theme + " overflow " + section + " " + width,
        );
      }
      await page.getByRole("button", { name: "Обзор", exact: true }).click();
      await page.evaluate(() => window.scrollTo(0, 0));
      if (width === 1440 || width === 1280 || width === 390)
        await page.screenshot({
          path: "docs/screenshots/redesign-" + theme + "-" + width + ".png",
          fullPage: false,
        });
    }
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 960 });
      await page.locator(".news-section").scrollIntoViewIfNeeded();
      await page.locator(".news-section").screenshot({
        path: "docs/screenshots/reference-news-" + theme + "-" + width + ".png",
      });
      await page.locator(".widget-grid").screenshot({
        path:
          "docs/screenshots/reference-widgets-" + theme + "-" + width + ".png",
      });
    }
    await page.getByRole("button", { name: "Создать привычку" }).click();
    await page.getByRole("dialog", { name: "Новая привычка" }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  }
  console.log(
    "PASS: both themes, all five sections at 1440/1280/768/390/320, text token contrast >= 4.5:1, dialog Escape",
  );

  assert.deepEqual(errors, []);
  console.log(
    "PASS: browser profile, habit dates/reload, events/backend restart, tarot/dice, theme persistence, RSS offline/retry/demo, responsive 390/320, no JS errors",
  );
} finally {
  await browser?.close();
  await stop();
  await fixture.cleanup();
}
