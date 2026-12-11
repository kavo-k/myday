import { test } from "node:test";
import assert from "node:assert/strict";
import { news, clearCache } from "../src/news.js";
test("RSS: корректные записи, повреждённый XML, ошибки, кэш и офлайн", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async (input) => {
      calls++;
      const url = String(input);
      if (url.includes("technology")) return new Response("broken xml");
      if (url.includes("gaming")) return new Response("", { status: 503 });
      return new Response(
        '<?xml version="1.0"?><rss version="2.0"><channel><title>Test</title><item><title>Fixture only</title><link>https://example.com/' +
          (url.includes("nasa") ? "science" : "world") +
          "</link><pubDate>Fri, 11 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Unsafe</title><link>javascript:alert(1)</link></item></channel></rss>",
      );
    };
    clearCache();
    const result = await news();
    assert.equal(result.articles.length, 2);
    assert.equal(result.statuses.filter((s) => !s.ok).length, 2);
    await news();
    assert.equal(calls, 4);
    process.env.RSS_OFFLINE = "1";
    clearCache();
    const offline = await news();
    assert.equal(offline.articles.length, 0);
    assert.equal(offline.statuses.filter((s) => !s.ok).length, 4);
  } finally {
    globalThis.fetch = original;
    delete process.env.RSS_OFFLINE;
    clearCache();
  }
});
import { feedImage } from "../src/news.js";
test("RSS image: только HTTPS, корректный HTML src, без исполнения HTML", () => {
  assert.equal(
    feedImage(
      undefined,
      '<img alt="photo" src="https://example.com/image.jpg?a=1&amp;b=2">',
    ),
    "https://example.com/image.jpg?a=1&b=2",
  );
  assert.equal(
    feedImage("javascript:alert(1)", '<img src="data:image/png;base64,abc">'),
    undefined,
  );
  assert.equal(
    feedImage("https://user:password@example.com/a.jpg", undefined),
    undefined,
  );
  assert.equal(feedImage(undefined, {}), undefined);
});
