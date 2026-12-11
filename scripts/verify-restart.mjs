import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import path from "node:path";
let child;
async function snapshot() {
  child = spawn(process.execPath, ["dist/index.js"], {
    cwd: path.resolve("server"),
    env: { ...process.env, PORT: "3003" },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise((resolve, reject) => {
    child.stdout.on("data", (d) => {
      if (String(d).includes("MyDay:")) resolve();
    });
    child.stderr.on("data", (d) => process.stderr.write(d));
    child.once("exit", (code) =>
      reject(Error("Backend startup failed: " + code)),
    );
    setTimeout(() => reject(Error("Startup timeout")), 15000).unref();
  });
  const response = await fetch("http://127.0.0.1:3003/api/state");
  assert.equal(response.status, 200);
  const state = await response.json();
  const ended = new Promise((r) => child.once("exit", r));
  child.kill();
  await ended;
  return state;
}
try {
  const first = await snapshot();
  const second = await snapshot();
  assert.deepEqual(second, first);
  console.log(
    "PASS production backend restart: identical profile, events, habits, completions, ratings, weights and history",
  );
  console.log("Counts:", {
    events: second.events.length,
    habits: second.habits.length,
    completions: second.habits.reduce((n, h) => n + h.completions.length, 0),
    ratings: Object.keys(second.ratings).length,
  });
} finally {
  child?.kill();
}
