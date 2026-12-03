import { describe, expect, it, vi } from 'vitest';
import { AuthError, NetworkError, ServerError, ValidationError, retryWithBackoff } from './errors';
import { mergeRecordsLww, resolveLastWriteWins } from './sync';

describe('errors, retryWithBackoff, and LWW conflict resolution', () => {
  it('constructs typed error subclasses inheriting AppError', () => {
    const netErr = new NetworkError();
    const authErr = new AuthError();
    const valErr = new ValidationError();
    const srvErr = new ServerError();

    expect(netErr.code).toBe('NETWORK_ERROR');
    expect(netErr.retryable).toBe(true);
    expect(authErr.code).toBe('AUTH_ERROR');
    expect(authErr.retryable).toBe(false);
    expect(valErr.code).toBe('VALIDATION_ERROR');
    expect(valErr.retryable).toBe(false);
    expect(srvErr.code).toBe('SERVER_ERROR');
    expect(srvErr.retryable).toBe(true);
  });

  it('retries retryable errors with exponential backoff and skips non-retryable errors', async () => {
    const sleepCalls: number[] = [];
    const sleep = vi.fn(async (ms: number) => {
      sleepCalls.push(ms);
    });

    let calls = 0;
    const value = await retryWithBackoff(
      async () => {
        calls += 1;
        if (calls < 3) {
          throw new NetworkError('Temporary glitch');
        }
        return 'ok';
      },
      { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 500, sleep },
    );

    expect(value).toBe('ok');
    expect(sleepCalls).toEqual([100, 200]);

    let authCalls = 0;
    await expect(
      retryWithBackoff(
        async () => {
          authCalls += 1;
          throw new AuthError('Expired token');
        },
        { maxAttempts: 4, baseDelayMs: 100, sleep },
      ),
    ).rejects.toBeInstanceOf(AuthError);
    expect(authCalls).toBe(1);
  });

  it('resolves conflicts with last-write-wins based on updated_at', () => {
    const older = { id: 'row-1', name: 'Oats (device A)', updated_at: '2026-12-03T10:00:00Z' };
    const newer = { id: 'row-1', name: 'Oats (device B)', updated_at: '2026-12-03T10:05:00Z' };

    expect(resolveLastWriteWins(older, newer)).toEqual({ winner: newer, source: 'existing' });
    expect(resolveLastWriteWins(newer, older)).toEqual({ winner: newer, source: 'incoming' });

    const mergedOrder1 = mergeRecordsLww([older], [newer]);
    const mergedOrder2 = mergeRecordsLww([newer], [older]);
    expect(mergedOrder1).toEqual([newer]);
    expect(mergedOrder2).toEqual([newer]);
  });
});
