import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

vi.mock('@sentry/nextjs', () => ({
  init: vi.fn(),
  addBreadcrumb: vi.fn(),
  captureMessage: vi.fn(),
  captureException: vi.fn(),
  captureRequestError: vi.fn(),
  withScope: (callback: (scope: { setExtras: ReturnType<typeof vi.fn> }) => void) =>
    callback({ setExtras: vi.fn() }),
}));
