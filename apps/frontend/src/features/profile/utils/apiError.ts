interface ApiErrorShape {
  response?: { data?: { message?: unknown; errorCode?: unknown } };
}

/** The API's own message (`error.response.data.message`), or a fallback. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const message = (err as ApiErrorShape | null)?.response?.data?.message;
  return typeof message === 'string' && message.trim() ? message : fallback;
}
