import "dotenv/config";
import { defineConfig } from "prisma/config";
const url = process.env.POSTGRES_DATABASE_URL;
if (!url) throw Error("Set POSTGRES_DATABASE_URL in server/.env");
export default defineConfig({
  schema: "prisma/postgresql/schema.prisma",
  migrations: { path: "prisma/postgresql/migrations" },
  datasource: { url },
});
