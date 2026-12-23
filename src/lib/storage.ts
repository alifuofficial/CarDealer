import { getOrganizationSecure } from "@/lib/server/organization";
import { writeFile, mkdir } from "fs/promises";
import path from "path";

const MAX_UPLOAD_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".ico",
  ".pdf",
]);

/**
 * Uploads a file either to local storage or FTP based on organization settings.
 * Returns the URL path to access the file.
 * Server-only helper — must NEVER be exported from a "use server" module.
 */
export async function uploadFile(file: File, prefix: string): Promise<string> {
  if (file.size > MAX_UPLOAD_SIZE) {
    throw new Error("File size exceeds the 10 MB limit.");
  }

  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`File type "${ext || "unknown"}" is not allowed.`);
  }

  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safePrefix) {
    throw new Error("Invalid upload prefix.");
  }

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);
  const fileName = `${safePrefix}-${Date.now()}${ext}`;

  const org = await getOrganizationSecure();

  if (org?.isFtpEnabled && org.ftpHost) {
    const ftp = require("basic-ftp");
    const client = new ftp.Client();
    try {
      await client.access({
        host: org.ftpHost,
        port: org.ftpPort || 21,
        user: org.ftpUser || "",
        password: org.ftpPassword || "",
        secure: org.ftpIsSecure,
      });

      const remoteRoot = org.ftpRoot || "/";
      await client.ensureDir(remoteRoot);

      const { Readable } = require("stream");
      const stream = Readable.from(buffer);

      // Use relative filename since we are already in the correct directory
      await client.uploadFrom(stream, fileName);

      return `/api/uploads/${fileName}`;
    } catch (err) {
      console.error("FTP Upload Error:", err);
      throw new Error(`FTP Upload failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      client.close();
    }
  } else {
    // Local storage
    const UPLOADS_DIR =
      process.env.NODE_ENV === "production"
        ? "/data/uploads"
        : path.join(process.cwd(), "public", "uploads");
    await mkdir(UPLOADS_DIR, { recursive: true });
    const filePath = path.join(UPLOADS_DIR, fileName);
    await writeFile(filePath, buffer);
    return `/api/uploads/${fileName}`;
  }
}
