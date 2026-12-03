import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';
import { logger } from '@fitnesstrek/shared';
import { ErrorBoundary } from '../src/components/ErrorBoundary';

function Thrower({ shouldThrow }: { shouldThrow: () => boolean }) {
  if (shouldThrow()) {
    throw new Error('Test render failure');
  }
  return <Text>Healthy content</Text>;
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders children when no error is thrown', async () => {
    await render(
      <ErrorBoundary>
        <Thrower shouldThrow={() => false} />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Healthy content')).toBeTruthy();
  });

  it('catches render errors, logs via logger.error, and recovers on retry', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const loggerErrorSpy = jest.spyOn(logger, 'error').mockImplementation(() => {});

    let shouldThrow = true;

    await render(
      <ErrorBoundary>
        <Thrower shouldThrow={() => shouldThrow} />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.getByText('Test render failure')).toBeTruthy();
    expect(loggerErrorSpy).toHaveBeenCalledWith(
      'Unhandled mobile render error',
      expect.objectContaining({ message: 'Test render failure' }),
      expect.any(Object),
    );

    shouldThrow = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByText('Healthy content')).toBeTruthy();
  });
});
