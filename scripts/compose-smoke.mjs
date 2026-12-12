import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const base = "http://127.0.0.1:8080";
async function request(path, method = "GET", body) {
  const response = await fetch(base + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  assert.ok(response.ok, `${method} ${path}: HTTP ${response.status}`);
  return response.json();
}
const page = await fetch(base);
assert.equal(page.status, 200);
const html = await page.text();
const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^" ]+)"/g)];
assert.ok(assets.length >= 2, "Production HTML must include built JS and CSS");
for (const [, asset] of assets) {
  const response = await fetch(base + asset);
  assert.equal(response.status, 200, `Missing production asset: ${asset}`);
  assert.ok(!response.headers.get("content-type")?.includes("text/html"));
}
const before = await request("/api/state");
// Deliberately refuse to overwrite a previously used reviewer environment.
assert.equal(
  before.profile.name,
  "",
  "Smoke test requires a fresh Compose volume",
);
assert.equal(before.habits.length, 0);
assert.equal(before.events.length, 0);
await request("/api/profile", "PUT", {
  name: "Compose reviewer",
  birthday: "1990-06-15",
  interests: ["science"],
});
const habit = await request("/api/habits", "POST", {
  name: "Review persistence",
});
await request(`/api/habits/${habit.id}/completion`, "PUT", {
  date: "2026-12-11",
  done: true,
});
await request("/api/events", "POST", {
  title: "Review event",
  date: "2026-12-11",
  time: "12:00",
});
const saved = await request("/api/state");
execFileSync("docker", ["compose", "restart", "db"], { stdio: "inherit" });
execFileSync("docker", ["compose", "restart", "app"], { stdio: "inherit" });
let after;
for (let i = 0; i < 30; i++) {
  try {
    after = await request("/api/state");
    break;
  } catch {
    await new Promise((r) => setTimeout(r, 1000));
  }
}
assert.deepEqual(after, saved, "Data must survive database and app restart");
const roles = execFileSync(
  "docker",
  [
    "compose",
    "exec",
    "-T",
    "db",
    "psql",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-Atc",
    "SELECT datname || ':' || pg_get_userbyid(datdba) FROM pg_database WHERE datname IN ('myday','myday_test') ORDER BY datname",
  ],
  { encoding: "utf8" },
).trim();
assert.equal(roles, "myday:myday_app\nmyday_test:myday_app");
const power = execFileSync(
  "docker",
  [
    "compose",
    "exec",
    "-T",
    "db",
    "psql",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-Atc",
    "SELECT rolsuper,rolcreatedb FROM pg_roles WHERE rolname='myday_app'",
  ],
  { encoding: "utf8" },
).trim();
assert.equal(power, "f|f");
console.log(
  "PASS Compose: HTTP, migrations, CRUD, restart persistence, separate test database and non-superuser app role",
);
