import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { logger } from '@fitnesstrek/shared';
import ErrorPage from '../error';
import NotFound from '../not-found';
import Home from '../page';

describe('Web foundational pages', () => {
  it('renders the home page with FitnessTrek title', () => {
    render(<Home />);
    expect(screen.getByRole('heading', { name: 'FitnessTrek' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trigger Test Error (Sentry)' })).toBeInTheDocument();
  });

  it('renders the not-found page with a link back home', () => {
    render(<NotFound />);
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
  });

  it('logs route errors and invokes reset on retry', () => {
    const loggerSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const reset = vi.fn();
    const error = Object.assign(new Error('Boom on web'), { digest: 'abc123' });

    render(<ErrorPage error={error} reset={reset} />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Boom on web')).toBeInTheDocument();
    expect(loggerSpy).toHaveBeenCalledWith('Unhandled Next.js route error', error, {
      digest: 'abc123',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
