import { AppError, logger } from '@fitnesstrek/shared';

export function mapSupabaseError(contextMessage: string, error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : 'Unexpected database error';

  const isNetwork = /network|fetch|timeout|failed to connect/i.test(rawMessage);
  const code = isNetwork ? 'NETWORK_ERROR' : 'SERVER_ERROR';

  logger.error(contextMessage, error, { code });

  return new AppError(rawMessage, {
    code,
    userMessage: isNetwork ? 'Connection lost. Check your network and tap Retry.' : contextMessage,
    retryable: true,
    cause: error,
  });
}
