import * as Sentry from '@sentry/nextjs';
import { configureWebLogger } from './src/lib/sentry';

const dsn = process.env['SENTRY_DSN'] ?? process.env['NEXT_PUBLIC_SENTRY_DSN'];

if (dsn && dsn.trim().length > 0) {
  Sentry.init({
    dsn: dsn.trim(),
    environment: process.env['NEXT_PUBLIC_APP_ENV'] ?? process.env['NODE_ENV'],
    tracesSampleRate: process.env['NODE_ENV'] === 'production' ? 0.2 : 1.0,
  });
}

configureWebLogger();
