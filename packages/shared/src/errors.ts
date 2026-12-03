export type AppErrorCode =
  | 'NETWORK_ERROR'
  | 'AUTH_ERROR'
  | 'PERMISSION_DENIED'
  | 'VALIDATION_ERROR'
  | 'SERVER_ERROR'
  | 'UNKNOWN_ERROR';

export interface AppErrorOptions {
  code: AppErrorCode;
  userMessage: string;
  retryable?: boolean;
  cause?: unknown;
}

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly userMessage: string;
  public readonly retryable: boolean;

  constructor(message: string, options: AppErrorOptions) {
    super(message, { cause: options.cause });
    this.name = 'AppError';
    this.code = options.code;
    this.userMessage = options.userMessage;
    this.retryable = options.retryable ?? false;
  }
}

export class NetworkError extends AppError {
  constructor(
    message = 'Network request failed',
    options?: Partial<Omit<AppErrorOptions, 'code'>>,
  ) {
    super(message, {
      code: 'NETWORK_ERROR',
      userMessage:
        options?.userMessage ?? 'You appear to be offline. Changes are saved and will sync soon.',
      retryable: options?.retryable ?? true,
      cause: options?.cause,
    });
    this.name = 'NetworkError';
  }
}

export class AuthError extends AppError {
  constructor(
    message = 'Authentication required or expired',
    options?: Partial<Omit<AppErrorOptions, 'code'>>,
  ) {
    super(message, {
      code: 'AUTH_ERROR',
      userMessage: options?.userMessage ?? 'Your session has expired. Please sign in again.',
      retryable: options?.retryable ?? false,
      cause: options?.cause,
    });
    this.name = 'AuthError';
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', options?: Partial<Omit<AppErrorOptions, 'code'>>) {
    super(message, {
      code: 'VALIDATION_ERROR',
      userMessage: options?.userMessage ?? 'Please check the entered values and try again.',
      retryable: options?.retryable ?? false,
      cause: options?.cause,
    });
    this.name = 'ValidationError';
  }
}

export class ServerError extends AppError {
  constructor(
    message = 'Server returned an unexpected error',
    options?: Partial<Omit<AppErrorOptions, 'code'>>,
  ) {
    super(message, {
      code: 'SERVER_ERROR',
      userMessage: options?.userMessage ?? 'Something went wrong on the server. Please retry.',
      retryable: options?.retryable ?? true,
      cause: options?.cause,
    });
    this.name = 'ServerError';
  }
}

export interface RetryBackoffOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitterRatio?: number;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export function isRetryableError(error: unknown): boolean {
  if (error instanceof AppError) {
    return error.retryable;
  }
  return true;
}

/**
 * Runs an async operation with exponential backoff retries on retryable errors.
 */
export async function retryWithBackoff<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryBackoffOptions = {},
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 400);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 5000);
  const jitterRatio = Math.max(0, Math.min(0.5, options.jitterRatio ?? 0));
  const shouldRetry = options.shouldRetry ?? ((err) => isRetryableError(err));
  const sleepFn = options.sleep ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation(attempt);
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts || !shouldRetry(error, attempt)) {
        throw error;
      }
      const rawDelay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitter = jitterRatio > 0 ? rawDelay * jitterRatio * Math.random() : 0;
      await sleepFn(Math.round(rawDelay + jitter));
    }
  }

  throw lastError;
}
