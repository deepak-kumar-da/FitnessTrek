import { describe, expect, it } from 'vitest';
import { buildManualFoodItem } from './calorieMath';
import {
  isValidBarcode,
  normalizeBarcodeInput,
  validateEmail,
  validateManualFoodInput,
  validatePassword,
  validateProfileForm,
} from './validators';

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

  it('validates barcodes, manual food label inputs, and builds manual food items', () => {
    expect(normalizeBarcodeInput(' 7376 2806 4502 ')).toBe('737628064502');
    expect(isValidBarcode('737628064502')).toBe(true);
    expect(isValidBarcode('12')).toBe(false);
    expect(isValidBarcode('bad barcode!')).toBe(false);

    const ok = validateManualFoodInput({
      name: 'Protein Bar',
      kcalPer100g: 380,
      proteinPer100g: 30,
      carbsPer100g: 35,
      fatPer100g: 12,
      servingGrams: 60,
    });
    expect(ok.valid).toBe(true);

    const bad = validateManualFoodInput({
      name: ' ',
      kcalPer100g: -10,
      proteinPer100g: 120,
      carbsPer100g: 10,
      fatPer100g: 10,
      servingGrams: 0,
    });
    expect(bad.valid).toBe(false);
    expect(Object.keys(bad.errors)).toEqual(
      expect.arrayContaining(['name', 'kcalPer100g', 'proteinPer100g', 'servingGrams']),
    );

    const built = buildManualFoodItem({
      barcode: '737628064502',
      name: 'Protein Bar',
      kcalPer100g: 380,
      proteinPer100g: 30,
      carbsPer100g: 35,
      fatPer100g: 12,
      defaultServingG: 60,
      servingLabel: '1 bar (60 g)',
    });
    expect(built.normalized_name).toBe('protein bar');
    expect(built.barcode).toBe('737628064502');
    expect(built.default_serving_g).toBe(60);
    expect(built.serving_label).toBe('1 bar (60 g)');
  });
});
