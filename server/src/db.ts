import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { databaseUrl } from "./config.js";
const connectionString = databaseUrl();
const schema = new URL(connectionString).searchParams.get("schema") ?? "public";
if (!/^[a-z][a-z0-9_]*$/.test(schema)) throw Error("Invalid database schema");
export const db = new PrismaClient({
  adapter: new PrismaPg(
    {
      connectionString,
      connectionTimeoutMillis: 5000,
      options: `-c search_path=${schema}`,
    },
    { schema },
  ),
});
export const userId = "local-user";
export async function initialize() {
  await db.user.upsert({
    where: { id: userId },
    create: { id: userId },
    update: {},
  });
}
