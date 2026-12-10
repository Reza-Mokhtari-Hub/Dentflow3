import mongoose from "mongoose";

mongoose.set("bufferCommands", false);

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  failed: boolean;
}

const globalForMongoose = globalThis as typeof globalThis & {
  __dentflowMongooseCache?: MongooseCache;
};

const cache: MongooseCache = globalForMongoose.__dentflowMongooseCache ?? {
  conn: null,
  promise: null,
  failed: false
};

globalForMongoose.__dentflowMongooseCache = cache;

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function isUsingMemoryFallback(): boolean {
  return !isDbConnected();
}

export async function connectDB(): Promise<boolean> {
  if (isDbConnected()) return true;

  const uri = process.env.MONGODB_URI?.trim();
  const isProdVercel = process.env.NODE_ENV === "production" && process.env.VERCEL === "1";

  if (!uri) {
    if (isProdVercel) {
      console.error("[DentFlow] MONGODB_URI is missing in production environment.");
    }
    return false;
  }

  if (!uri.startsWith("mongodb://") && !uri.startsWith("mongodb+srv://")) {
    console.warn("[DentFlow] Invalid MONGODB_URI scheme.");
    return false;
  }

  if (cache.failed && !cache.promise) {
    return false;
  }

  try {
    if (!cache.promise) {
      cache.promise = mongoose.connect(uri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 20000
      });
    }
    cache.conn = await cache.promise;
    cache.failed = false;
    return isDbConnected();
  } catch (err) {
    cache.promise = null;
    cache.failed = true;
    console.warn("[DentFlow] MongoDB connection unavailable; using dev in-memory fallback:", (err as Error).message);
    return false;
  }
}
