import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { app } from "./app";
import { connectDB, isUsingMemoryFallback } from "./db";
import { ensureSeeded } from "./store";

async function startProdServer() {
  await connectDB();
  await ensureSeeded();

  const distDir = path.resolve(process.cwd(), "dist");
  const assetsDir = path.join(distDir, "assets");
  const indexHtmlPath = path.join(distDir, "index.html");

  if (fs.existsSync(assetsDir)) {
    app.use("/assets", express.static(assetsDir, { maxAge: "1y", immutable: true }));
  }

  app.use(
    express.static(distDir, {
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".cjs") || filePath.endsWith(".map")) {
          res.status(404);
        }
      }
    })
  );

  app.get(/^(?!\/api\/|\/uploads\/).*/, (_req, res) => {
    if (fs.existsSync(indexHtmlPath)) {
      res.sendFile(indexHtmlPath);
    } else {
      res.status(404).send("Build artifacts not found. Run npm run build first.");
    }
  });

  const port = Number(process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => {
    const modeLabel = isUsingMemoryFallback() ? "in-memory fallback" : "MongoDB";
    console.log(`[DentFlow] Production server running on http://0.0.0.0:${port} (${modeLabel})`);
  });
}

startProdServer().catch((err) => {
  console.error("[DentFlow] Failed to start production server:", err);
  process.exit(1);
});
