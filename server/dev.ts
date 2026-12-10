import "dotenv/config";
import { createServer as createViteServer } from "vite";
import { app } from "./app";
import { connectDB, isUsingMemoryFallback } from "./db";
import { ensureSeeded } from "./store";

async function startDevServer() {
  await connectDB();
  await ensureSeeded();

  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "spa"
  });

  app.use(vite.middlewares);

  const port = Number(process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => {
    const modeLabel = isUsingMemoryFallback() ? "in-memory dev fallback" : "MongoDB";
    console.log(`[DentFlow] Dev server running on http://localhost:${port} (${modeLabel})`);
  });
}

startDevServer().catch((err) => {
  console.error("[DentFlow] Failed to start dev server:", err);
  process.exit(1);
});
