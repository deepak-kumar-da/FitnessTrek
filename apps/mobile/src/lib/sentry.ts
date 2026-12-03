import * as Sentry from '@sentry/react-native';
import { configureLogger, type LogContext, type LogLevel } from '@fitnesstrek/shared';
import Constants from 'expo-constants';
import { enqueueAppLog } from './appLogQueue';

let initialized = false;

function mapSeverity(level: LogLevel): Sentry.SeverityLevel {
  if (level === 'warn') {
    return 'warning';
  }
  return level;
}

export function getMobileReleaseIdentifier(): { release: string; dist: string } {
  const version = Constants.expoConfig?.version ?? '0.1.0';
  const build = Constants.nativeBuildVersion ?? '1';
  return {
    release: `fitnesstrek@${version}+${build}`,
    dist: String(build),
  };
}

export function initMobileSentry(): void {
  if (initialized) {
    return;
  }
  initialized = true;

  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  const hasDsn = Boolean(dsn && dsn.trim().length > 0);
  const environment = process.env.EXPO_PUBLIC_APP_ENV ?? (__DEV__ ? 'development' : 'production');
  const { release, dist } = getMobileReleaseIdentifier();

  if (hasDsn && dsn) {
    Sentry.init({
      dsn: dsn.trim(),
      environment,
      release,
      dist,
      debug: __DEV__,
      enableAutoSessionTracking: true,
      tracesSampleRate: __DEV__ ? 1.0 : 0.2,
    });
  }

  configureLogger({
    isDev: __DEV__,
    reportErrorsInDev: hasDsn,
    onLog(entry): void {
      void enqueueAppLog(entry);
    },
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
