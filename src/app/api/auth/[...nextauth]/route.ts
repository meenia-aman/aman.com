import { authReady, handlers } from "@/auth";

function withAuthConfiguration(handler: typeof handlers.GET) {
  return (request: Parameters<typeof handler>[0]) => {
    if (authReady()) return handler(request);
    return new Response("Authentication is unavailable.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  };
}

export const GET = withAuthConfiguration(handlers.GET);
export const POST = withAuthConfiguration(handlers.POST);
