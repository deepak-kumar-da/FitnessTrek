import * as Sentry from '@sentry/nextjs';
import { configureLogger, type LogContext, type LogLevel } from '@fitnesstrek/shared';

let configured = false;

function mapSeverity(level: LogLevel): Sentry.SeverityLevel {
  if (level === 'warn') {
    return 'warning';
  }
  return level;
}

export function configureWebLogger(): void {
  if (configured) {
    return;
  }
  configured = true;

  const isDev = process.env['NODE_ENV'] !== 'production';

  configureLogger({
    isDev,
    reporter: {
      addBreadcrumb(breadcrumb): void {
        Sentry.addBreadcrumb({
          category: breadcrumb.category,
          message: breadcrumb.message,
          level: mapSeverity(breadcrumb.level),
          ...(breadcrumb.data !== undefined ? { data: breadcrumb.data } : {}),
        });
      },
      captureMessage(
        message: string,
        level: 'info' | 'warning' | 'error',
        context?: LogContext,
      ): void {
        Sentry.withScope((scope) => {
          if (context !== undefined) {
            scope.setExtras(context);
          }
          Sentry.captureMessage(message, level);
        });
      },
      captureException(error: Error, context?: LogContext): void {
        Sentry.withScope((scope) => {
          if (context !== undefined) {
            scope.setExtras(context);
          }
          Sentry.captureException(error);
        });
      },
    },
  });
}
