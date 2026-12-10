export function postgresErrorCode(error: unknown): string | undefined {
  if (!(error instanceof Error)) return;
  if ("code" in error && typeof error.code === "string") return error.code;
  return postgresErrorCode(error.cause);
}
