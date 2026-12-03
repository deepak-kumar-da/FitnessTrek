import { describe, expect, it } from 'vitest';
import { validateEmail, validatePassword, validateProfileForm } from './validators';

describe('validators', () => {
  it('validates email and password formats', () => {
    expect(validateEmail('user@example.com')).toBeNull();
    expect(validateEmail('invalid-email')).not.toBeNull();
    expect(validatePassword('secret12')).toBeNull();
    expect(validatePassword('123')).not.toBeNull();
  });

  it('validates profile onboarding form values', () => {
    const today = new Date('2026-12-03T00:00:00Z');
    const valid = validateProfileForm(
      {
        gender: 'female',
        heightCm: 165,
        birthYear: 1999,
        currentWeightKg: 64,
        goalWeightKg: 59,
        targetDate: '2027-04-01',
        activityLevel: 'moderate',
        units: 'metric',
      },
      today,
    );
    expect(valid.valid).toBe(true);
    expect(valid.errors).toEqual({});

    const invalid = validateProfileForm(
      {
        gender: 'male',
        heightCm: 20,
        birthYear: 2024,
        currentWeightKg: 10,
        goalWeightKg: 600,
        targetDate: '2026-12-01',
        activityLevel: 'light',
        units: 'imperial',
      },
      today,
    );
    expect(invalid.valid).toBe(false);
    expect(Object.keys(invalid.errors)).toEqual(
      expect.arrayContaining([
        'heightCm',
        'birthYear',
        'currentWeightKg',
        'goalWeightKg',
        'targetDate',
      ]),
    );
  });
});
