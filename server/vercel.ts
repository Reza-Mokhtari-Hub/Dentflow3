import { app } from "./app";
import { connectDB } from "./db";
import { ensureSeeded } from "./store";

let initPromise: Promise<void> | null = null;

function ensureInit() {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        await connectDB();
        await ensureSeeded();
      } catch (err) {
        console.error("[DentFlow] Database initialization error on Vercel:", err);
      }
    })();
  }
  return initPromise;
}

export default async function handler(req: any, res: any) {
  await ensureInit();
  return app(req, res);
}

export { app };
