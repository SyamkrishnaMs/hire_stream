import { v2 as cloudinary } from "cloudinary";

interface ResolvedCloudinaryCredentials {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

/**
 * Reads an environment variable dynamically at runtime so Next.js/Vercel never
 * inlines an empty build-time value. Trims whitespace and strips accidental
 * surrounding quotes from copy-pasted Vercel dashboard values.
 */
function readRuntimeEnv(name: string): string {
  const raw = process.env[name];
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/^(['"])(.*)\1$/, "$2").trim();
}

/**
 * Parses a standard CLOUDINARY_URL (`cloudinary://api_key:api_secret@cloud_name`).
 */
function parseCloudinaryUrl(
  rawUrl: string
): Partial<ResolvedCloudinaryCredentials> | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "cloudinary:") return null;
    const cloudName = parsed.hostname.trim();
    const apiKey = decodeURIComponent(parsed.username).trim();
    const apiSecret = decodeURIComponent(parsed.password).trim();
    return {
      cloudName: cloudName || undefined,
      apiKey: apiKey || undefined,
      apiSecret: apiSecret || undefined,
    };
  } catch {
    return null;
  }
}

function resolveCloudinaryCredentials(): ResolvedCloudinaryCredentials {
  let cloudName = readRuntimeEnv("CLOUDINARY_CLOUD_NAME");
  let apiKey = readRuntimeEnv("CLOUDINARY_API_KEY");
  let apiSecret = readRuntimeEnv("CLOUDINARY_API_SECRET");

  const rawUrl = readRuntimeEnv("CLOUDINARY_URL");
  if ((!cloudName || !apiKey || !apiSecret) && rawUrl) {
    const parsed = parseCloudinaryUrl(rawUrl);
    if (parsed) {
      cloudName = cloudName || parsed.cloudName || "";
      apiKey = apiKey || parsed.apiKey || "";
      apiSecret = apiSecret || parsed.apiSecret || "";
    }
  }

  const missingKeys: string[] = [];
  if (!cloudName) missingKeys.push("CLOUDINARY_CLOUD_NAME");
  if (!apiKey) missingKeys.push("CLOUDINARY_API_KEY");
  if (!apiSecret) missingKeys.push("CLOUDINARY_API_SECRET");

  if (missingKeys.length > 0) {
    const urlStatus = rawUrl
      ? parseCloudinaryUrl(rawUrl)
        ? "present (incomplete)"
        : "present (invalid format)"
      : "not set";
    const diagnostics = {
      missingKeys,
      cloudinaryUrl: urlStatus,
      vercelEnv: process.env.VERCEL_ENV || "unknown",
      nodeEnv: process.env.NODE_ENV || "unknown",
    };
    console.error("Cloudinary configuration incomplete:", diagnostics);
    throw new Error(
      `Cloudinary credentials (${missingKeys.join(", ")}) are missing at runtime (CLOUDINARY_URL: ${urlStatus}).`
    );
  }

  return { cloudName, apiKey, apiSecret };
}

function ensureCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = resolveCloudinaryCredentials();
  const current = cloudinary.config();

  if (
    current.cloud_name !== cloudName ||
    String(current.api_key ?? "") !== apiKey ||
    current.api_secret !== apiSecret ||
    current.secure !== true
  ) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }
}

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
}

/**
 * Uploads an in-memory file buffer (resume or offer letter PDF) to Cloudinary.
 */
export async function uploadBufferToCloudinary(
  buffer: Buffer,
  options: {
    folder: string;
    publicId?: string;
    resourceType?: "auto" | "raw" | "image";
  }
): Promise<CloudinaryUploadResult> {
  ensureCloudinaryConfigured();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder,
        public_id: options.publicId,
        resource_type: options.resourceType ?? "raw",
        overwrite: true,
      },
      (error, result) => {
        if (error || !result) {
          return reject(error ?? new Error("Cloudinary upload failed."));
        }
        resolve({
          secureUrl: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    stream.end(buffer);
  });
}

/**
 * Deletes an asset from Cloudinary by its public ID.
 */
export async function deleteFromCloudinary(
  publicId: string,
  resourceType: "raw" | "image" = "raw"
): Promise<void> {
  if (!publicId) return;
  ensureCloudinaryConfigured();
  await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
}
