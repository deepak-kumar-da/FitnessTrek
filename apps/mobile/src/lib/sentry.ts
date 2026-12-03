import * as Sentry from '@sentry/react-native';
import { configureLogger, type LogContext, type LogLevel } from '@fitnesstrek/shared';

let initialized = false;

function mapSeverity(level: LogLevel): Sentry.SeverityLevel {
  if (level === 'warn') {
    return 'warning';
  }
  return level;
}

export function initMobileSentry(): void {
  if (initialized) {
    return;
  }
  initialized = true;

  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  const environment = process.env.EXPO_PUBLIC_APP_ENV ?? (__DEV__ ? 'development' : 'production');

  if (dsn && dsn.trim().length > 0) {
    Sentry.init({
      dsn: dsn.trim(),
      environment,
      debug: __DEV__,
      enableAutoSessionTracking: true,
      tracesSampleRate: __DEV__ ? 1.0 : 0.2,
    });
  }

  configureLogger({
    isDev: __DEV__,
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

export function triggerMobileTestError(): void {
  const testError = new Error('FitnessTrek deliberate mobile test error');
  Sentry.captureException(testError);
  throw testError;
}
