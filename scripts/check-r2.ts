// Smoke test for src/lib/storage/r2.ts. Run: npm run r2:check
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function check() {
  const r2 = await import("../src/lib/storage/r2");
  const key = `_healthcheck/${crypto.randomUUID()}.txt`;
  const body = `r2 check ${new Date().toISOString()}`;
  const step = (name: string) => console.log(`ok  ${name}`);

  try {
    await r2.putObject(key, body, "text/plain");
    step("putObject");

    const head = await r2.headObject(key);
    if (head?.byteSize !== Buffer.byteLength(body)) throw new Error(`headObject size mismatch: ${head?.byteSize}`);
    step(`headObject (${head.byteSize} bytes, ${head.contentType})`);

    const bytes = await r2.getObjectBytes(key);
    if (Buffer.from(bytes ?? []).toString() !== body) throw new Error("getObjectBytes content mismatch");
    step("getObjectBytes");

    const signedGet = await fetch(await r2.presignGet(key, 60));
    if (!signedGet.ok || (await signedGet.text()) !== body) throw new Error(`presignGet fetch failed: ${signedGet.status}`);
    step("presignGet (signed URL readable)");

    const unsigned = await fetch(`${r2.r2Endpoint()}/${process.env.R2_BUCKET_NAME}/${key}`);
    if (unsigned.ok) throw new Error("Unsigned request succeeded: bucket is NOT private");
    step(`unsigned request refused (${unsigned.status}), bucket is private`);

    const putKey = `${key}.presigned`;
    const putUrl = await r2.presignPut(putKey, "text/plain", 60, Buffer.byteLength(body));
    const signedPut = await fetch(putUrl, { method: "PUT", headers: r2.presignedPutHeaders("text/plain"), body });
    if (!signedPut.ok) throw new Error(`presignPut upload failed: ${signedPut.status}`);
    const replay = await fetch(putUrl, { method: "PUT", headers: r2.presignedPutHeaders("text/plain"), body });
    if (replay.status !== 412) throw new Error(`presigned PUT replay was not rejected: ${replay.status}`);
    step("presignPut (signed create-only upload; replay rejected with 412)");

    const origin = new URL(process.env.SITE_URL || "http://localhost:3000").origin;
    for (const method of ["PUT", "GET"]) {
      const url = method === "PUT" ? await r2.presignPut(putKey, "text/plain", 60) : await r2.presignGet(key, 60);
      const requestHeaders = method === "PUT" ? "content-type,if-none-match" : "content-type";
      const preflight = await fetch(url, {
        method: "OPTIONS",
        headers: { Origin: origin, "Access-Control-Request-Method": method, "Access-Control-Request-Headers": requestHeaders },
      });
      const allowOrigin = preflight.headers.get("access-control-allow-origin");
      const allowMethods = preflight.headers.get("access-control-allow-methods") ?? "";
      if (!preflight.ok || (allowOrigin !== origin && allowOrigin !== "*") || !allowMethods.includes(method)) {
        throw new Error(`CORS preflight for ${method} (${requestHeaders}) from ${origin} rejected (status ${preflight.status}, allow-origin=${allowOrigin}, allow-methods=${allowMethods}). Add If-None-Match to the bucket CORS AllowedHeaders.`);
      }
    }
    const corsGet = await fetch(await r2.presignGet(key, 60), { headers: { Origin: origin } });
    const exposed = corsGet.headers.get("access-control-expose-headers") ?? "";
    step(`CORS preflight PUT + GET allowed for ${origin}${exposed.toLowerCase().includes("etag") ? ", ETag exposed" : ", WARNING: ETag not exposed"}`);

    await r2.deleteObjects([key, putKey]);
    if (await r2.headObject(key) || await r2.headObject(putKey)) throw new Error("objects still exist after delete");
    step("deleteObjects");

    console.log("\nR2 is working.");
  } catch (error) {
    await r2.deleteObjects([key, `${key}.presigned`]).catch(() => {});
    throw error;
  }
}

check().catch((error) => {
  console.error("\nR2 check failed:", error instanceof Error ? `${error.name}: ${error.message}` : error);
  process.exit(1);
});
