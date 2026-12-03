jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  wrap: (component: unknown) => component,
  addBreadcrumb: jest.fn(),
  captureMessage: jest.fn(),
  captureException: jest.fn(),
  withScope: (callback: (scope: { setExtras: jest.Mock }) => void) =>
    callback({ setExtras: jest.fn() }),
}));
