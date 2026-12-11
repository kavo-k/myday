import "dotenv/config";
export function databaseUrl(): string {
  const value = process.env.POSTGRES_DATABASE_URL;
  if (!value) throw Error("POSTGRES_DATABASE_URL отсутствует в server/.env");
  const url = new URL(value);
  if (!["postgresql:", "postgres:"].includes(url.protocol))
    throw Error("Требуется PostgreSQL URL");
  if (
    process.env.NODE_ENV === "test" &&
    decodeURIComponent(url.pathname) !== "/myday_test"
  )
    throw Error("Тесты разрешены только в myday_test");
  return value;
}
export function safeError(error: unknown): string {
  let message = error instanceof Error ? error.message : String(error);
  for (const value of [
    process.env.POSTGRES_DATABASE_URL,
    process.env.TEST_DATABASE_URL,
    process.env.DATABASE_URL,
  ]) {
    if (!value) continue;
    message = message.replaceAll(value, "[REDACTED]");
    try {
      const pass = decodeURIComponent(new URL(value).password);
      if (pass) message = message.replaceAll(pass, "[REDACTED]");
    } catch {}
  }
  return message;
}
