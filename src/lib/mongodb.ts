import dns from "node:dns";
import mongoose from "mongoose";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  fallbackDnsApplied?: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? {
  conn: null,
  promise: null,
  fallbackDnsApplied: false,
};

global.mongooseCache = cached;

const FALLBACK_DNS_SERVERS = ["8.8.8.8", "1.1.1.1"];

function isSrvDnsError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; syscall?: string; message?: string };
  const msg = err.message || "";
  return (
    err.syscall === "querySrv" ||
    msg.includes("querySrv") ||
    err.code === "ECONNREFUSED" ||
    err.code === "ETIMEOUT" ||
    err.code === "ESERVFAIL" ||
    err.code === "ENOTFOUND" ||
    err.code === "EREFUSED"
  );
}

async function connectOnce(mongoUri: string): Promise<typeof mongoose> {
  return mongoose.connect(mongoUri, {
    bufferCommands: false,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    family: 4,
  });
}

/**
 * Establishes and caches a singleton Mongoose connection across hot reloads.
 * Automatically falls back to public DNS (8.8.8.8 / 1.1.1.1) if a Windows/ISP
 * DNS server fails to resolve MongoDB Atlas `mongodb+srv://` records.
 */
export async function connectToDatabase(): Promise<typeof mongoose> {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_DB_URL;
  if (!mongoUri) {
    throw new Error(
      "MONGODB_URI (or MONGO_DB_URL) is not defined in environment variables."
    );
  }

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (mongoose.connection.readyState === 0) {
    cached.conn = null;
  }

  if (!cached.promise) {
    cached.promise = (async () => {
      try {
        return await connectOnce(mongoUri);
      } catch (error) {
        const shouldRetryWithPublicDns =
          mongoUri.startsWith("mongodb+srv://") &&
          !cached.fallbackDnsApplied &&
          isSrvDnsError(error);

        if (!shouldRetryWithPublicDns) {
          throw error;
        }

        const customServers = process.env.MONGO_DNS_SERVERS
          ? process.env.MONGO_DNS_SERVERS.split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : FALLBACK_DNS_SERVERS;

        try {
          dns.setServers(customServers);
          cached.fallbackDnsApplied = true;
          console.warn(
            `[mongodb] SRV DNS lookup failed with system DNS; retrying using DNS servers: ${customServers.join(", ")}`
          );
          return await connectOnce(mongoUri);
        } catch (retryError) {
          const detail =
            retryError instanceof Error
              ? retryError.message
              : String(retryError);
          throw new Error(
            `Failed to connect to MongoDB Atlas (${detail}). Check your internet/firewall, whitelist your IP in Atlas Network Access, or switch MONGO_DB_URL to the standard non-SRV mongodb:// connection string.`
          );
        }
      }
    })();
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    throw error;
  }

  return cached.conn;
}
