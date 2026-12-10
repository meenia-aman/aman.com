import "server-only";
import type { RequestSchema } from "@/validation/common";

type RouteOptions<Context, Input> = {
  schema: RequestSchema<Input>;
  read: (request: Request, context: Context) => unknown;
  authorize?: (request: Request) => Promise<Response | undefined>;
  invalid?: () => Response;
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
      if (!input.success) return options.invalid?.() ?? apiError("Invalid request.", 400);
      return await handler(request, input.data);
    } catch (error) {
      if (error instanceof HttpError) return apiError(error.message, error.status);
      const message = options.failureMessage ?? "The request could not be completed. Try again.";
      console.error("Route handler failed.", request.method, new URL(request.url).pathname);
      return apiError(message, 500);
    }
  };
}
