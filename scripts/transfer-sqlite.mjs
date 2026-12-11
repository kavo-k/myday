import { config } from "dotenv";
import { DatabaseSync, backup } from "node:sqlite";
import pg from "pg";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
config({ path: "server/.env", quiet: true });
pg.types.setTypeParser(
  1114,
  (value) => new Date(value.replace(" ", "T") + "Z"),
);
const tables = [
  "User",
  "Event",
  "Habit",
  "Rating",
  "Weight",
  "RatingChange",
  "Completion",
];
const stamp = new Date()
  .toISOString()
  .replaceAll(":", "-")
  .replaceAll(".", "-");
const manifestPath = "backups/postgresql-transfer.json";
function normalized(rows) {
  return rows
    .map((row) =>
      Object.fromEntries(
        Object.keys(row)
          .sort()
          .map((key) => {
            let value = row[key];
            if (["updatedAt", "createdAt"].includes(key) && value !== null)
              value = new Date(
                typeof value === "bigint"
                  ? Number(value)
                  : typeof value === "string" && /^\d+$/.test(value)
                    ? Number(value)
                    : value,
              ).toISOString();
            return [key, value];
          }),
      ),
    )
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
const mode = process.argv[2];
let client;
try {
  if (mode === "backup") {
    await mkdir("backups", { recursive: true });
    const source = path.resolve("server/prisma/myday.db");
    const file = path.resolve(`backups/myday-before-postgres-${stamp}.db`);
    const db = new DatabaseSync(source, { readOnly: true });
    await backup(db, file);
    db.close();
    const copy = new DatabaseSync(file, { readOnly: true });
    if (copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("SQLite integrity check failed");
    const counts = Object.fromEntries(
      tables.map((t) => [
        t,
        copy.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n,
      ]),
    );
    copy.close();
    await writeFile(
      manifestPath,
      JSON.stringify(
        {
          source,
          backup: file,
          sha256: createHash("sha256")
            .update(await readFile(file))
            .digest("hex"),
          counts,
          createdAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    );
    console.log("Backup saved:", file);
    console.log("Counts:", counts);
  } else if (mode === "import" || mode === "verify") {
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    const bytes = await readFile(manifest.backup);
    if (createHash("sha256").update(bytes).digest("hex") !== manifest.sha256)
      throw Error("Backup checksum mismatch");
    const sqlite = new DatabaseSync(manifest.backup, { readOnly: true });
    const source = Object.fromEntries(
      tables.map((t) => [
        t,
        normalized(sqlite.prepare(`SELECT * FROM "${t}"`).all()),
      ]),
    );
    sqlite.close();
    const url = process.env.POSTGRES_DATABASE_URL;
    if (!url) throw Error("POSTGRES_DATABASE_URL missing");
    const parsed = new URL(url);
    if (
      decodeURIComponent(parsed.pathname) !== "/myday" ||
      !["localhost", "127.0.0.1"].includes(parsed.hostname)
    )
      throw Error("Transfer restricted to local myday database");
    client = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 5000,
    });
    await client.connect();
    await client.query("BEGIN");
    await client.query(
      'LOCK TABLE "User", "Event", "Habit", "Rating", "Weight", "RatingChange", "Completion" IN ACCESS EXCLUSIVE MODE',
    );
    if (mode === "import") {
      for (const table of tables)
        if (
          Number(
            (await client.query(`SELECT COUNT(*) AS n FROM "${table}"`)).rows[0]
              .n,
          ) !== 0
        )
          throw Error("Target is not empty. Refusing import; use verify.");
      for (const table of tables)
        for (const row of source[table]) {
          const keys = Object.keys(row);
          await client.query(
            `INSERT INTO "${table}" (${keys.map((k) => '"' + k + '"').join(",")}) VALUES (${keys.map((_, i) => "$" + (i + 1)).join(",")})`,
            keys.map((k) => row[k]),
          );
        }
    }
    for (const table of tables) {
      const target = normalized(
        (await client.query(`SELECT * FROM "${table}"`)).rows,
      );
      if (JSON.stringify(target) !== JSON.stringify(source[table]))
        throw Error(`Data mismatch in ${table}`);
      console.log(`${table}: ${target.length} rows, all values match`);
    }
    await client.query("COMMIT");
    console.log(
      mode === "import"
        ? "Transfer committed; complete row comparison passed."
        : "Complete row comparison passed.",
    );
  } else
    throw Error("Usage: node scripts/transfer-sqlite.mjs backup|import|verify");
} catch (e) {
  if (client) await client.query("ROLLBACK").catch(() => {});
  let message = String(e.message);
  for (const secret of [
    process.env.POSTGRES_DATABASE_URL,
    process.env.DATABASE_URL,
  ])
    if (secret) {
      message = message.replaceAll(secret, "[REDACTED]");
      try {
        const pass = decodeURIComponent(new URL(secret).password);
        if (pass) message = message.replaceAll(pass, "[REDACTED]");
      } catch {}
    }
  console.error("Transfer failed:", e.code ?? "", message);
  process.exitCode = 1;
} finally {
  await client?.end();
}
