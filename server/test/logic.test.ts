import { test } from "node:test";
import assert from "node:assert/strict";
import {
  age,
  validDate,
  previousDate,
  streak,
  weight,
  score,
  zodiac,
  localDate,
} from "../src/logic.js";
import {
  dateKey,
  parseDate,
  shift,
  streak as clientStreak,
} from "../../client/src/logic.js";
test("возраст до, в день и после дня рождения", () => {
  assert.equal(age("2000-12-11", "2026-12-10"), 25);
  assert.equal(age("2000-12-11", "2026-12-11"), 26);
  assert.equal(age("2000-12-11", "2026-12-12"), 26);
  assert.equal(age("2000-02-29", "2025-02-28"), 24);
  assert.equal(age("2000-02-29", "2025-03-01"), 25);
});
test("календарные даты, високосный год и границы года", () => {
  assert.ok(validDate("2024-02-29"));
  for (const d of [
    "2025-02-29",
    "2026-04-31",
    "2026-13-01",
    "2026-1-01",
    "1899-12-31",
  ])
    assert.equal(validDate(d), false);
  assert.equal(previousDate("2024-03-01"), "2024-02-29");
  assert.equal(previousDate("2026-01-01"), "2025-12-31");
});
test("клиентские даты остаются локальными, включая переход DST", () => {
  for (const zone of [
    "Europe/Moscow",
    "America/Los_Angeles",
    "Pacific/Kiritimati",
  ]) {
    process.env.TZ = zone;
    for (const d of ["2026-03-08", "2026-11-01", "2026-01-01"])
      assert.equal(dateKey(parseDate(d)), d);
    assert.equal(shift("2026-03-08", 1), "2026-03-09");
    assert.equal(localDate(new Date(2026, 0, 1, 0, 15)), "2026-01-01");
  }
});
test("серия привязана к выбранному дню и не перескакивает пропуски", () => {
  const d = ["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-13"];
  for (const fn of [streak, clientStreak]) {
    assert.equal(fn(d, "2026-12-11"), 3);
    assert.equal(fn(d, "2026-12-12"), 0);
    assert.equal(fn(d, "2026-12-13"), 1);
  }
});
test("нулевые веса, границы и ранжирование", () => {
  assert.equal(weight([]), 0);
  assert.equal(weight(Array(8).fill(1)), 5);
  assert.equal(weight(Array(8).fill(-1)), -5);
  const now = Date.parse("2026-12-11T12:00Z");
  assert.equal(
    score("games", "2026-12-11T12:00Z", ["games"], { games: 1 }, now).total,
    6,
  );
  assert.equal(score("world", "2026-11-01T12:00Z", [], {}, now).total, 0);
});
test("границы знаков зодиака", () => {
  assert.equal(zodiac("2000-03-20"), "Рыбы");
  assert.equal(zodiac("2000-03-21"), "Овен");
  assert.equal(zodiac("2000-12-22"), "Козерог");
});
