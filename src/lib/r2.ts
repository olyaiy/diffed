import { DeleteObjectsCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

/**
 * Write access to the outputs bucket. Used by the ingest script and by
 * admin server actions; never imported by public pages.
 */
export type RunFile = "index.html" | "poster.jpg" | "full.jpg" | "App.tsx";

const contentTypes: Record<RunFile, string> = {
  "index.html": "text/html; charset=utf-8",
  "poster.jpg": "image/jpeg",
  "full.jpg": "image/jpeg",
  "App.tsx": "text/plain; charset=utf-8",
};

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.local and fill it in.`);
  return value;
}

let cached: { client: S3Client; bucket: string } | undefined;

function r2() {
  cached ??= {
    client: new S3Client({
      region: "auto",
      endpoint: `https://${need("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: need("R2_ACCESS_KEY_ID"), secretAccessKey: need("R2_SECRET_ACCESS_KEY") },
    }),
    bucket: need("R2_BUCKET"),
  };
  return cached;
}

/**
 * Upload one file of a run. Keys are content-addressed, so files are cached
 * forever. `contentType` overrides the default, e.g. a PNG poster uploaded
 * by hand is still stored as poster.jpg but served as image/png.
 */
export async function putRunFile(hash: string, name: RunFile, body: Uint8Array | string, contentType?: string) {
  const { client, bucket } = r2();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: `runs/${hash}/${name}`,
      Body: body,
      ContentType: contentType ?? contentTypes[name],
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

/** Whether a run's files are already uploaded. */
export async function runExists(hash: string): Promise<boolean> {
  const { client, bucket } = r2();
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: `runs/${hash}/index.html` }));
    return true;
  } catch {
    return false;
  }
}

/** Delete every file of the given runs. */
export async function deleteRunFiles(hashes: string[]) {
  const { client, bucket } = r2();
  for (const hash of hashes) {
    const { Contents = [] } = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: `runs/${hash}/` }));
    if (Contents.length) {
      await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: Contents.map((o) => ({ Key: o.Key })) } }));
    }
  }
}

// ---- Skill files ----

const EXT_TYPES: Record<string, string> = {
  md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  json: "application/json; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  ts: "text/plain; charset=utf-8",
  py: "text/plain; charset=utf-8",
  sh: "text/plain; charset=utf-8",
  html: "text/plain; charset=utf-8", // shown as source, never rendered from the bucket
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export function skillFileType(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (!path.includes(".") || !(ext in EXT_TYPES)) return path.includes(".") ? "application/octet-stream" : "text/plain; charset=utf-8";
  return EXT_TYPES[ext];
}

/** Skill files are keyed by git's blob hash, so each distinct file is stored once and never changes. */
export async function putSkillFile(blobSha: string, body: Uint8Array, contentType: string) {
  const { client, bucket } = r2();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: `skill-files/${blobSha}`,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

export async function skillFileExists(blobSha: string): Promise<boolean> {
  const { client, bucket } = r2();
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: `skill-files/${blobSha}` }));
    return true;
  } catch {
    return false;
  }
}

/** Any other public, never-changing file, e.g. a publisher's logo. */
export async function putPublicFile(key: string, body: Uint8Array, contentType: string) {
  const { client, bucket } = r2();
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable" }));
}
