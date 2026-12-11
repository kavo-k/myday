import pg from "pg";
import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true,
});
export function assertTestUrl(value: string): URL {
  const url = new URL(value);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    decodeURIComponent(url.pathname) !== "/myday_test"
  )
    throw Error(
      "Tests require the separate local myday_test database; refusing personal database",
    );
  return url;
}
export async function createTestDatabase() {
  const source =
    process.env.TEST_DATABASE_URL ?? process.env.POSTGRES_DATABASE_URL;
  if (!source) throw Error("Set TEST_DATABASE_URL or POSTGRES_DATABASE_URL");
  const base = new URL(source);
  if (!process.env.TEST_DATABASE_URL) base.pathname = "/myday_test";
  assertTestUrl(base.href);
  const schema = "myday_test_" + randomUUID().replaceAll("-", "");
  base.searchParams.set("schema", schema);
  const client = new pg.Client({
    connectionString: base.href,
    connectionTimeoutMillis: 5000,
  });
  try {
    await client.connect();
  } catch (e) {
    await client.end();
    const code = (e as { code?: string }).code;
    throw Error(
      `Test PostgreSQL connection failed (${code ?? "network"}). Create myday_test owned by myday_app or check TEST_DATABASE_URL.`,
    );
  }
  if (
    (await client.query("SELECT current_database() AS name")).rows[0].name !==
    "myday_test"
  ) {
    await client.end();
    throw Error("Unsafe test database");
  }
  await client.query(`CREATE SCHEMA "${schema}"`);
  const cleanup = async () => {
    try {
      if (
        (await client.query("SELECT current_database() AS name")).rows[0]
          .name !== "myday_test" ||
        !/^myday_test_[a-f0-9]{32}$/.test(schema)
      )
        throw Error("Unsafe cleanup");
      await client.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await client.end();
    }
  };
  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          fileURLToPath(
            new URL(
              "../../node_modules/prisma/build/index.js",
              import.meta.url,
            ),
          ),
          "migrate",
          "deploy",
        ],
        {
          cwd: fileURLToPath(new URL("../", import.meta.url)),
          env: { ...process.env, POSTGRES_DATABASE_URL: base.href },
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      let output = "";
      child.stdout.on("data", (d) => (output += String(d)));
      child.stderr.on("data", (d) => (output += String(d)));
      child.on("error", () =>
        reject(Error("Failed to launch test migrations")),
      );
      child.on("exit", (code) => {
        if (code === 0) resolve();
        else {
          let safe = output.replaceAll(base.href, "[REDACTED]");
          const pass = decodeURIComponent(base.password);
          if (pass) safe = safe.replaceAll(pass, "[REDACTED]");
          reject(Error("Test migration failed: " + safe));
        }
      });
    });
  } catch (e) {
    await cleanup();
    throw e;
  }
  return { url: base.href, cleanup };
}
