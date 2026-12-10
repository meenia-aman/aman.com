import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const scheme = "scrypt-v1";
const saltBytes = 16;
const keyBytes = 64;
const workFactor = { N: 1 << 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keyBytes, workFactor, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(saltBytes);
  const hash = await derive(password, salt);
  return `${scheme}:${salt.toString("base64url")}:${hash.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [version, encodedSalt, encodedHash, extra] = stored.split(":");
  if (version !== scheme || !encodedSalt || !encodedHash || extra !== undefined) return false;
  const salt = Buffer.from(encodedSalt, "base64url");
  const expected = Buffer.from(encodedHash, "base64url");
  if (salt.length !== saltBytes || expected.length !== keyBytes) return false;
  return timingSafeEqual(await derive(password, salt), expected);
}
