'use client';

import { useState } from 'react';
import { logger } from '@fitnesstrek/shared';

export function CrashTestButton() {
  const [shouldCrash, setShouldCrash] = useState(false);

  if (shouldCrash) {
    throw new Error('FitnessTrek deliberate web test error');
  }

  const handleTriggerCrash = (): void => {
    logger.warn('User triggered deliberate web test error', { surface: 'web-home' });
    setShouldCrash(true);
  };

  return (
    <button
      type="button"
      onClick={handleTriggerCrash}
      className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500"
    >
      Trigger Test Error (Sentry)
    </button>
  );
}
