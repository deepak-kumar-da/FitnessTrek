import {
  AppError,
  AuthError,
  NetworkError,
  ServerError,
  ValidationError,
  logger,
} from '@fitnesstrek/shared';

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Unexpected server error';
}

export function mapWebSupabaseError(contextMessage: string, error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const rawMessage = extractErrorMessage(error);
  let mapped: AppError;

  if (
    /network request failed|failed to fetch|fetch|timeout|offline|econnrefused|enotfound/i.test(
      rawMessage,
    )
  ) {
    mapped = new NetworkError(rawMessage, {
      userMessage: 'Connection error. Check your network and try again.',
      cause: error,
    });
  } else if (
    /jwt|token expired|invalid claim|unauthorized|not authenticated|auth session missing|401/i.test(
      rawMessage,
    )
  ) {
    mapped = new AuthError(rawMessage, {
      userMessage: 'Your session expired. Please sign in again.',
      cause: error,
    });
  } else if (/violates check|invalid input|validation/i.test(rawMessage)) {
    mapped = new ValidationError(rawMessage, {
      userMessage: contextMessage,
      cause: error,
    });
  } else {
    mapped = new ServerError(rawMessage, {
      userMessage: contextMessage,
      cause: error,
    });
  }

  logger.error(contextMessage, error, { code: mapped.code });
  return mapped;
}
