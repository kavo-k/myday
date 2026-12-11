export function dateKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function parseDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
export function shift(s: string, n: number): string {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
export function streak(dates: string[], selected: string): number {
  let d = selected,
    n = 0;
  const set = new Set(dates);
  while (set.has(d)) {
    n++;
    d = shift(d, -1);
  }
  return n;
}
export function hash(s: string): number {
  return [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
}
export const intentions = [
  "Один небольшой шаг сегодня — уже движение вперёд.",
  "Оставьте место для того, что приносит вам радость.",
  "Можно двигаться в своём темпе.",
  "Замечайте то, что уже получается.",
  "Выделите время на отдых без чувства вины.",
  "Сегодня можно начать с самого простого.",
];
export const horoscopes = [
  "День для любопытства: попробуйте посмотреть на привычное по-новому.",
  "Сегодня уделите внимание разговору, который давно откладывали.",
  "Пусть спокойный ритм поможет сосредоточиться на важном.",
  "Небольшое изменение планов может открыть интересную возможность.",
  "Подходящий сюжет дня — забота о себе и близких.",
  "Найдите повод отметить даже маленькую победу.",
];
export const tarot = [
  {
    name: "Звезда",
    symbol: "✧",
    text: "Образ надежды. Вспомните, что вдохновляет вас продолжать.",
  },
  {
    name: "Солнце",
    symbol: "☀",
    text: "Образ радости. Найдите сегодня простой повод улыбнуться.",
  },
  {
    name: "Маг",
    symbol: "✦",
    text: "Образ инициативы. Какой небольшой шаг вам уже доступен?",
  },
  {
    name: "Мир",
    symbol: "◎",
    text: "Образ завершения. Отметьте то, что удалось довести до конца.",
  },
  {
    name: "Сила",
    symbol: "♧",
    text: "Образ мягкой настойчивости. Терпение тоже помогает двигаться.",
  },
  {
    name: "Отшельник",
    symbol: "☽",
    text: "Образ тишины. Дайте себе немного времени без спешки.",
  },
];
export function randomInt(max: number): number {
  const a = new Uint32Array(1);
  const limit = Math.floor(4294967296 / max) * max;
  do {
    crypto.getRandomValues(a);
  } while (a[0] >= limit);
  return a[0] % max;
}
