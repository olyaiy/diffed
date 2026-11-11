import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { requireEnv } from "./env";

/**
 * Write access to the outputs bucket. Scripts only; the web app reads
 * files through the public URL and never holds these keys.
 */
const client = new S3Client({
  region: "auto",
  endpoint: `https://${requireEnv("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: requireEnv("R2_ACCESS_KEY_ID"),
    secretAccessKey: requireEnv("R2_SECRET_ACCESS_KEY"),
  },
});

const bucket = requireEnv("R2_BUCKET");

const contentTypes: Record<string, string> = {
  html: "text/html; charset=utf-8",
  jpg: "image/jpeg",
  tsx: "text/plain; charset=utf-8",
};

/** Upload one file of a run. Keys are content-addressed, so files are cached forever. */
export async function putRunFile(hash: string, name: string, body: Uint8Array | string): Promise<void> {
  const ext = name.split(".").pop() ?? "";
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: `runs/${hash}/${name}`,
      Body: body,
      ContentType: contentTypes[ext] ?? "application/octet-stream",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

/** Whether a run's files are already uploaded, so re-ingesting skips them. */
export async function runExists(hash: string): Promise<boolean> {
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: `runs/${hash}/index.html` }));
    return true;
  } catch {
    return false;
  }
}
