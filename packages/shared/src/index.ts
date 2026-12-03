export const APP_NAME = 'FitnessTrek';

export { AppError, type AppErrorCode, type AppErrorOptions } from './errors';
export {
  configureLogger,
  createLogger,
  getLoggerConfig,
  logger,
  type LogContext,
  type Logger,
  type LoggerConfig,
  type LogLevel,
  type SentryReporter,
} from './logger';
