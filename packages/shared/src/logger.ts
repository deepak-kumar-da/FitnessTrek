export type LogLevel = 'info' | 'warn' | 'error';

export type LogContext = Record<string, unknown>;

export interface SentryReporter {
  addBreadcrumb: (breadcrumb: {
    category: string;
    message: string;
    level: LogLevel;
    data?: LogContext;
  }) => void;
  captureMessage: (
    message: string,
    level: 'info' | 'warning' | 'error',
    context?: LogContext,
  ) => void;
  captureException: (error: Error, context?: LogContext) => void;
}

export interface LogEntryEvent {
  level: LogLevel;
  message: string;
  context?: LogContext;
  errorMessage?: string;
}

export interface LoggerConfig {
  isDev: boolean;
  reporter?: SentryReporter;
  reportErrorsInDev?: boolean;
  onLog?: (entry: LogEntryEvent) => void;
}

export interface Logger {
  info: (message: string, context?: LogContext) => void;
  warn: (message: string, context?: LogContext) => void;
  error: (message: string, error?: unknown, context?: LogContext) => void;
}

const defaultIsDev = (): boolean => {
  const maybeProcess = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process;
  if (maybeProcess?.env && typeof maybeProcess.env['NODE_ENV'] === 'string') {
    return maybeProcess.env['NODE_ENV'] !== 'production';
  }
  return true;
};

let activeConfig: LoggerConfig = {
  isDev: defaultIsDev(),
};

export function configureLogger(config: LoggerConfig): void {
  activeConfig = { ...config };
}

export function getLoggerConfig(): Readonly<LoggerConfig> {
  return activeConfig;
}

function toError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof Error) {
    return error;
  }
  if (typeof error === 'string' && error.length > 0) {
    return new Error(error);
  }
  return new Error(fallbackMessage);
}

export function createLogger(getConfig: () => LoggerConfig = () => activeConfig): Logger {
  return {
    info(message: string, context?: LogContext): void {
      const { isDev, reporter, onLog } = getConfig();
      onLog?.({ level: 'info', message, context });
      if (isDev) {
        if (context !== undefined) {
          console.info(`[INFO] ${message}`, context);
        } else {
          console.info(`[INFO] ${message}`);
        }
        return;
      }

      if (reporter) {
        reporter.addBreadcrumb({
          category: 'app.log',
          message,
          level: 'info',
          ...(context !== undefined ? { data: context } : {}),
        });
      }
    },

    warn(message: string, context?: LogContext): void {
      const { isDev, reporter, reportErrorsInDev, onLog } = getConfig();
      onLog?.({ level: 'warn', message, context });
      if (isDev) {
        if (context !== undefined) {
          console.warn(`[WARN] ${message}`, context);
        } else {
          console.warn(`[WARN] ${message}`);
        }
        if (!reportErrorsInDev) {
          return;
        }
      }

      if (reporter) {
        reporter.captureMessage(message, 'warning', context);
      }
    },

    error(message: string, error?: unknown, context?: LogContext): void {
      const { isDev, reporter, reportErrorsInDev, onLog } = getConfig();
      const errorMessage =
        error instanceof Error ? error.message : typeof error === 'string' ? error : undefined;
      onLog?.({ level: 'error', message, context, errorMessage });

      if (isDev) {
        if (error !== undefined && context !== undefined) {
          console.error(`[ERROR] ${message}`, error, context);
        } else if (error !== undefined) {
          console.error(`[ERROR] ${message}`, error);
        } else if (context !== undefined) {
          console.error(`[ERROR] ${message}`, context);
        } else {
          console.error(`[ERROR] ${message}`);
        }
        if (!reportErrorsInDev) {
          return;
        }
      }

      if (reporter) {
        const mergedContext: LogContext =
          error !== undefined && !(error instanceof Error)
            ? { ...context, originalError: error, logMessage: message }
            : context !== undefined
              ? { ...context, logMessage: message }
              : { logMessage: message };

        if (error === undefined) {
          reporter.captureMessage(message, 'error', mergedContext);
          return;
        }
        reporter.captureException(toError(error, message), mergedContext);
      }
    },
  };
}

export const logger: Logger = createLogger();
