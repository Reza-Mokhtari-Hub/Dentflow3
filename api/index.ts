import type { IncomingMessage, ServerResponse } from "node:http";
import { app } from "../server/app";
import { connectDB } from "../server/db";
import { ensureSeeded } from "../server/store";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await connectDB();
  await ensureSeeded();
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
