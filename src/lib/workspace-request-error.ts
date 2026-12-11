import { isNetworkError } from "./workspace-client";

export function workspaceRequestMessage(failure: unknown, fallback: string) {
  if (isNetworkError(failure)) {
    return typeof navigator !== "undefined" && navigator.onLine === false ? "You’re offline. Reconnect, then try again."
      : "Connection lost. Check your connection and try again.";
  }
  return failure instanceof Error && !(failure instanceof SyntaxError) ? failure.message : fallback;
}
