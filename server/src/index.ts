import { app } from "./app.js";
import { db, initialize } from "./db.js";
import { safeError } from "./config.js";
try {
  await initialize();
  const server = app.listen(
    Number(process.env.PORT ?? 3001),
    process.env.HOST ?? "127.0.0.1",
    () => console.log(`MyDay: http://127.0.0.1:${process.env.PORT ?? 3001}`),
  );
  server.on("error", (error) => {
    console.error(safeError(error));
    void db.$disconnect();
    process.exitCode = 1;
  });
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () =>
      server.close(() => {
        void db.$disconnect().then(() => process.exit(0));
      }),
    );
} catch (error) {
  console.error(safeError(error));
  await db.$disconnect();
  process.exitCode = 1;
}
