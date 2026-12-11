export const categories = ["technology", "games", "science", "world"] as const;
export type Category = (typeof categories)[number];
export function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s < "1900-01-01" || s > "2199-12-31")
    return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function age(birthday: string, today: string): number {
  return (
    Number(today.slice(0, 4)) -
    Number(birthday.slice(0, 4)) -
    (today.slice(5) < birthday.slice(5) ? 1 : 0)
  );
}
export function previousDate(s: string): string {
  const d = new Date(`${s}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
export function streak(dates: string[], selected: string): number {
  const done = new Set(dates);
  let n = 0,
    day = selected;
  while (done.has(day)) {
    n++;
    day = previousDate(day);
  }
  return n;
}
export function weight(values: number[]): number {
  return Math.max(
    -5,
    Math.min(
      5,
      values.reduce((a, b) => a + b, 0),
    ),
  );
}
export function score(
  category: string,
  published: string,
  interests: string[],
  weights: Record<string, number>,
  now = Date.now(),
) {
  const interest = interests.includes(category) ? 3 : 0;
  const adaptation = weights[category] ?? 0;
  const freshness = Math.max(
    0,
    2 - Math.max(0, (now - Date.parse(published)) / 86400000) / 7,
  );
  return {
    total: interest + adaptation + freshness,
    interest,
    adaptation,
    freshness,
  };
}
export function zodiac(b: string): string {
  const md = Number(b.slice(5).replace("-", ""));
  const cutoffs: [number, string][] = [
    [120, "Козерог"],
    [219, "Водолей"],
    [321, "Рыбы"],
    [420, "Овен"],
    [521, "Телец"],
    [621, "Близнецы"],
    [723, "Рак"],
    [823, "Лев"],
    [923, "Дева"],
    [1023, "Весы"],
    [1122, "Скорпион"],
    [1222, "Стрелец"],
    [1232, "Козерог"],
  ];
  return cutoffs.find(([limit]) => md < limit)![1];
}
