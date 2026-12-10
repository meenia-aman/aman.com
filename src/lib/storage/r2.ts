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
