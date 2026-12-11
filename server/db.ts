import mongoose from "mongoose";

mongoose.set("bufferCommands", false);

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  lastAttemptAt: number;
}

const globalForMongoose = globalThis as typeof globalThis & {
  __dentflowMongooseCache?: MongooseCache;
};

const cache: MongooseCache = globalForMongoose.__dentflowMongooseCache ?? {
  conn: null,
  promise: null,
  lastAttemptAt: 0
};

globalForMongoose.__dentflowMongooseCache = cache;

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function isUsingMemoryFallback(): boolean {
  return !isDbConnected();
}

export function getDbInfo(): {
  connected: boolean;
  mode: "mongodb" | "memory";
  host?: string;
  dbName?: string;
  readyState: number;
} {
  const ready = mongoose.connection.readyState;
  const isConn = ready === 1;
  return {
    connected: isConn,
    mode: isConn ? "mongodb" : "memory",
    host: isConn ? mongoose.connection.host : undefined,
    dbName: isConn ? mongoose.connection.name : undefined,
    readyState: ready
  };
}

export async function connectDB(forceRetry = false): Promise<boolean> {
  if (isDbConnected()) return true;

  const uri = process.env.MONGODB_URI?.trim();
  const envDbName = process.env.MONGODB_DB?.trim();
  const isProdVercel = process.env.NODE_ENV === "production" && process.env.VERCEL === "1";

  if (!uri) {
    if (isProdVercel) {
      console.warn("[DentFlow] MONGODB_URI is not set in environment variables. Running in-memory mode.");
    }
    return false;
  }

  if (!uri.startsWith("mongodb://") && !uri.startsWith("mongodb+srv://")) {
    console.warn("[DentFlow] Invalid MONGODB_URI scheme. Must start with mongodb:// or mongodb+srv://");
    return false;
  }

  let targetDbName = envDbName || "dentflow";
  let finalUri = uri;
  try {
    const urlObj = new URL(uri.replace("mongodb+srv://", "https://").replace("mongodb://", "https://"));
    const uriDbPath = urlObj.pathname.replace(/^\/+|\/+$/g, "");
    if (!envDbName && uriDbPath && uriDbPath !== "test") {
      targetDbName = uriDbPath;
    }
    if (!uriDbPath || uriDbPath === "test" || (envDbName && uriDbPath !== envDbName)) {
      if (finalUri.includes("?")) {
        const qIndex = finalUri.indexOf("?");
        const basePart = finalUri.slice(0, qIndex);
        const queryPart = finalUri.slice(qIndex + 1);
        const schemeEnd = basePart.indexOf("://") + 3;
        const slashIdx = basePart.indexOf("/", schemeEnd);
        const hostBase = slashIdx === -1 ? basePart : basePart.slice(0, slashIdx);
        finalUri = `${hostBase}/${targetDbName}?${queryPart}`;
      } else {
        const schemeEnd = finalUri.indexOf("://") + 3;
        const slashIdx = finalUri.indexOf("/", schemeEnd);
        const hostBase = slashIdx === -1 ? finalUri : finalUri.slice(0, slashIdx);
        finalUri = `${hostBase}/${targetDbName}`;
      }
    }
  } catch {
    // fallback if URL parsing fails; dbName option below still enforces target database
  }

  if (forceRetry) {
    cache.promise = null;
    cache.conn = null;
  }

  const now = Date.now();
  // Allow retry if forceRetry is requested or at least 3 seconds have passed since last failed attempt
  if (!forceRetry && cache.lastAttemptAt && now - cache.lastAttemptAt < 3000 && !cache.promise) {
    return false;
  }

  cache.lastAttemptAt = now;

  try {
    if (!cache.promise) {
      cache.promise = mongoose.connect(finalUri, {
        dbName: targetDbName,
        maxPoolSize: 10,
        minPoolSize: 1,
        serverSelectionTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        family: 4 // Prefer IPv4 for cloud serverless stability
      });
    }

    cache.conn = await cache.promise;
    console.log(`[DentFlow] MongoDB connected successfully to database: "${mongoose.connection.name}" on host: "${mongoose.connection.host}"`);
    return isDbConnected();
  } catch (err) {
    cache.promise = null;
    cache.conn = null;
    console.warn("[DentFlow] MongoDB connection attempt failed; falling back to memory mode:", (err as Error).message);
    return false;
  }
}
