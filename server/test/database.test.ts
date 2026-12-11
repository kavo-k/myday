import { test } from "node:test";
import assert from "node:assert/strict";
import { assertTestUrl } from "./database.js";
test("test database guard rejects personal/remote databases", () => {
  for (const url of [
    "postgresql://localhost/myday",
    "postgresql://localhost/postgres",
    "postgresql://example.com/myday_test",
    "file:myday_test",
  ])
    assert.throws(() => assertTestUrl(url));
  assert.equal(
    assertTestUrl("postgresql://localhost/myday_test").pathname,
    "/myday_test",
  );
});
