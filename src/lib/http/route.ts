import "server-only";
import type { RequestSchema } from "@/validation/common";

type ValidationError = { issues: { path: PropertyKey[]; message: string }[] };

type RouteOptions<Context, Input> = {
  schema: RequestSchema<Input>;
  read: (request: Request, context: Context) => unknown;
  authorize?: (request: Request) => Promise<Response | undefined>;
  invalid?: (error: ValidationError) => Response;
  failureMessage?: string;
};

export function apiError(message: string, status: number) {
  return Response.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function emptyNotFound() {
  return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
}

export class HttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function defineRoute<Context, Input>(
  options: RouteOptions<Context, Input>,
  handler: (request: Request, input: Input) => Response | Promise<Response>,
) {
  return async (request: Request, context: Context): Promise<Response> => {
    try {
      const rejection = await options.authorize?.(request);
      if (rejection) return rejection;

      const input = options.schema.safeParse(await options.read(request, context));
      if (!input.success) return options.invalid?.(input.error) ?? apiError("Invalid request.", 400);
      return await handler(request, input.data);
    } catch (error) {
      if (error instanceof HttpError) return apiError(error.message, error.status);
      const message = options.failureMessage ?? "The request could not be completed. Try again.";
      console.error("Route handler failed.", request.method, new URL(request.url).pathname);
      return apiError(message, 500);
    }
  };
}

/** Reads a bounded JSON request body. Invalid or oversized bodies become 400 and 413 responses. */
export async function readJson(request: Request, maxBytes = 128 * 1024): Promise<unknown> {
  if (!request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase().endsWith("json")) {
    throw new HttpError("Send a JSON request body.", 415);
  }
  const tooLarge = () => new HttpError("The request body is too large.", 413);
  if (Number(request.headers.get("content-length")) > maxBytes) throw tooLarge();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError("The request body is not valid JSON.", 400);
  }
}

/** A 400 response naming the first invalid field, for JSON APIs whose clients show the message. */
export function invalidRequest({ issues: [issue] }: ValidationError) {
  if (!issue) return apiError("Invalid request.", 400);
  const field = issue.path.filter((part) => part !== "body" && part !== "params").join(".");
  return apiError(field ? `${field}: ${issue.message}` : issue.message, 400);
}
