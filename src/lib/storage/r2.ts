import "server-only";
import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash } from "node:crypto";

type R2Config = { client: S3Client; bucket: string };

let config: R2Config | undefined;

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not configured.`);
  return value;
}

export function r2Endpoint(): string {
  return process.env.R2_ENDPOINT?.trim() || `https://${required("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`;
}

function r2(): R2Config {
  config ??= {
    bucket: required("R2_BUCKET_NAME"),
    client: new S3Client({
      region: "auto",
      endpoint: r2Endpoint(),
      credentials: {
        accessKeyId: required("R2_ACCESS_KEY_ID"),
        secretAccessKey: required("R2_SECRET_ACCESS_KEY"),
      },
    }),
  };
  return config;
}

export async function putObject(key: string, body: Uint8Array | string, contentType: string, cacheControl?: string): Promise<void> {
  const { client, bucket } = r2();
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl }));
}

export async function copyObject(sourceKey: string, targetKey: string): Promise<void> {
  const { client, bucket } = r2();
  await client.send(new CopyObjectCommand({ Bucket: bucket, CopySource: `${bucket}/${encodeURIComponent(sourceKey).replaceAll("%2F", "/")}`, Key: targetKey }));
}

export async function getObjectBytes(key: string): Promise<Uint8Array | null> {
  const { client, bucket } = r2();
  try {
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    return result.Body ? await result.Body.transformToByteArray() : null;
  } catch (error) {
    if (error instanceof Error && error.name === "NoSuchKey") return null;
    throw error;
  }
}

/** An object's bytes as a web stream, for relaying it to the browser. Null if it doesn't exist. */
export async function getObjectStream(key: string): Promise<{ body: ReadableStream<Uint8Array>; byteSize?: number; contentType?: string } | null> {
  const { client, bucket } = r2();
  try {
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!result.Body) return null;
    return { body: result.Body.transformToWebStream() as ReadableStream<Uint8Array>, byteSize: result.ContentLength, contentType: result.ContentType };
  } catch (error) {
    if (error instanceof Error && error.name === "NoSuchKey") return null;
    throw error;
  }
}

/** Writes an object only if the key is unused, like a presigned create-only PUT. Returns false if it already exists. */
export async function putObjectIfAbsent(key: string, body: Uint8Array, contentType: string): Promise<boolean> {
  const { client, bucket } = r2();
  try {
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, IfNoneMatch: "*" }));
    return true;
  } catch (error) {
    if (error instanceof Error && (error.name === "PreconditionFailed" || (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 412)) return false;
    throw error;
  }
}

/** SHA-256 of an object, streamed so large objects are never held in memory. Null if it doesn't exist. */
export async function hashObject(key: string): Promise<string | null> {
  const { client, bucket } = r2();
  try {
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const hash = createHash("sha256");
    for await (const chunk of result.Body as AsyncIterable<Uint8Array>) hash.update(chunk);
    return hash.digest("hex");
  } catch (error) {
    if (error instanceof Error && error.name === "NoSuchKey") return null;
    throw error;
  }
}

export async function headObject(key: string): Promise<{ byteSize: number; contentType?: string } | null> {
  const { client, bucket } = r2();
  try {
    const result = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { byteSize: result.ContentLength ?? 0, contentType: result.ContentType };
  } catch (error) {
    if (error instanceof NotFound || (error instanceof Error && error.name === "NotFound")) return null;
    throw error;
  }
}

/** Headers the uploader must send with a URL from `presignPut`. */
export function presignedPutHeaders(contentType: string) {
  return { "Content-Type": contentType, "If-None-Match": "*" };
}

/**
 * Signs a create-only PUT for exactly `byteSize` bytes of `contentType`. R2 rejects uploads whose
 * Content-Length or Content-Type differ from the signed values, and `If-None-Match: *` stops a
 * replayed URL from overwriting the object once it exists.
 */
export async function presignPut(key: string, contentType: string, expiresIn = 120, byteSize?: number): Promise<string> {
  const { client, bucket } = r2();
  const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: byteSize, IfNoneMatch: "*" });
  const signableHeaders = new Set(["content-type", "if-none-match", ...(byteSize === undefined ? [] : ["content-length"])]);
  return getSignedUrl(client, command, { expiresIn, signableHeaders });
}

type PresignGetOptions = { signingDate?: Date; cacheControl?: string; contentDisposition?: string };

export async function presignGet(key: string, expiresIn = 120, { signingDate, cacheControl, contentDisposition }: PresignGetOptions = {}): Promise<string> {
  const { client, bucket } = r2();
  const command = new GetObjectCommand({
    Bucket: bucket, Key: key, ResponseCacheControl: cacheControl, ResponseContentDisposition: contentDisposition,
  });
  return getSignedUrl(client, command, { expiresIn, signingDate });
}

export async function deleteObjects(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const { client, bucket } = r2();
  for (let i = 0; i < keys.length; i += 1000) {
    const batch = keys.slice(i, i + 1000);
    const result = await client.send(new DeleteObjectsCommand({
      Bucket: bucket,
      Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
    }));
    if (result.Errors?.length) throw new Error(`Failed to delete ${result.Errors.length} R2 object(s).`);
  }
}
