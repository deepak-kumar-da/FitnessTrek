import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger, type LoggerConfig, type SentryReporter } from './logger';

function createMockReporter(): SentryReporter {
  return {
    addBreadcrumb: vi.fn(),
    captureMessage: vi.fn(),
    captureException: vi.fn(),
  };
}

describe('logger', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs to console in development mode and does not call Sentry reporter', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const reporter = createMockReporter();

    const config: LoggerConfig = { isDev: true, reporter };
    const testLogger = createLogger(() => config);

    testLogger.info('App started', { screen: 'home' });
    testLogger.warn('Slow response', { durationMs: 850 });
    const err = new Error('Boom');
    testLogger.error('Request failed', err, { endpoint: '/api/health' });

    expect(infoSpy).toHaveBeenCalledWith('[INFO] App started', { screen: 'home' });
    expect(warnSpy).toHaveBeenCalledWith('[WARN] Slow response', { durationMs: 850 });
    expect(errorSpy).toHaveBeenCalledWith('[ERROR] Request failed', err, {
      endpoint: '/api/health',
    });

    expect(reporter.addBreadcrumb).not.toHaveBeenCalled();
    expect(reporter.captureMessage).not.toHaveBeenCalled();
    expect(reporter.captureException).not.toHaveBeenCalled();
  });

  it('routes info, warn, and error to Sentry reporter in production mode', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const reporter = createMockReporter();

    const config: LoggerConfig = { isDev: false, reporter };
    const testLogger = createLogger(() => config);

    testLogger.info('Signed in', { method: 'email' });
    testLogger.warn('Cache miss');
    const err = new Error('Database timeout');
    testLogger.error('Failed to save log', err, { table: 'food_logs' });
    testLogger.error('Unexpected string failure', 'raw string error');
    testLogger.error('Message-only error');

    expect(infoSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();

    expect(reporter.addBreadcrumb).toHaveBeenCalledWith({
      category: 'app.log',
      message: 'Signed in',
      level: 'info',
      data: { method: 'email' },
    });
    expect(reporter.captureMessage).toHaveBeenCalledWith('Cache miss', 'warning', undefined);
    expect(reporter.captureException).toHaveBeenCalledWith(err, {
      table: 'food_logs',
      logMessage: 'Failed to save log',
    });
    expect(reporter.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'raw string error' }),
      {
        originalError: 'raw string error',
        logMessage: 'Unexpected string failure',
      },
    );
    expect(reporter.captureMessage).toHaveBeenCalledWith('Message-only error', 'error', {
      logMessage: 'Message-only error',
    });
  });
});
