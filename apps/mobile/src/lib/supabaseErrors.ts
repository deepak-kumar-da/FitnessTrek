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
  return 'Unexpected database error';
}

export function isNetworkLikeError(error: unknown): boolean {
  if (error instanceof NetworkError) {
    return true;
  }
  if (error instanceof AppError && error.code === 'NETWORK_ERROR') {
    return true;
  }
  const message = extractErrorMessage(error);
  return /network request failed|failed to fetch|network|fetch|timeout|failed to connect|offline|econnrefused|enotfound/i.test(
    message,
  );
}

export function isAuthLikeError(error: unknown): boolean {
  if (error instanceof AuthError) {
    return true;
  }
  if (error instanceof AppError && error.code === 'AUTH_ERROR') {
    return true;
  }
  const message = extractErrorMessage(error);
  return /jwt|token expired|invalid claim|unauthorized|not authenticated|auth session missing|401/i.test(
    message,
  );
}

export function mapSupabaseError(contextMessage: string, error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const rawMessage = extractErrorMessage(error);
  let mapped: AppError;

  if (isNetworkLikeError(error)) {
    mapped = new NetworkError(rawMessage, {
      userMessage: 'Connection lost. Check your network and tap Retry.',
      cause: error,
    });
  } else if (isAuthLikeError(error)) {
    mapped = new AuthError(rawMessage, {
      userMessage: 'Your session expired. Please sign in again to sync your data.',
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
