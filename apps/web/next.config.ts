import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs/config';

const nextConfig: NextConfig = {
  transpilePackages: ['@fitnesstrek/shared'],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

const hasSentryAuth = Boolean(
  process.env['SENTRY_AUTH_TOKEN'] && process.env['SENTRY_ORG'] && process.env['SENTRY_PROJECT'],
);

export default withSentryConfig(nextConfig, {
  silent: !hasSentryAuth,
  org: process.env['SENTRY_ORG'],
  project: process.env['SENTRY_PROJECT'],
  sourcemaps: {
    disable: !hasSentryAuth,
  },
});
