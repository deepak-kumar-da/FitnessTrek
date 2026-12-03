import { ACTIVITY_MULTIPLIERS } from './calorieMath';
import type { ActivityLevel, Gender, Units } from './types';

export interface ProfileFormValues {
  gender: Gender;
  heightCm: number;
  birthYear: number;
  currentWeightKg: number;
  goalWeightKg: number;
  targetDate: string;
  activityLevel: ActivityLevel;
  units: Units;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isGender(value: string): value is Gender {
  return value === 'male' || value === 'female' || value === 'other';
}

export function isActivityLevel(value: string): value is ActivityLevel {
  return Object.prototype.hasOwnProperty.call(ACTIVITY_MULTIPLIERS, value);
}

export function isUnits(value: string): value is Units {
  return value === 'metric' || value === 'imperial';
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (trimmed.length === 0) {
    return 'Email is required.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  return null;
}

export function validateProfileForm(
  values: ProfileFormValues,
  today: Date = new Date(),
): ValidationResult {
  const errors: Record<string, string> = {};
  const currentYear = today.getUTCFullYear();

  if (!Number.isFinite(values.heightCm) || values.heightCm <= 50 || values.heightCm >= 300) {
    errors['heightCm'] = 'Height must be between 51 cm and 299 cm.';
  }

  if (
    !Number.isInteger(values.birthYear) ||
    values.birthYear < 1900 ||
    values.birthYear > currentYear - 10
  ) {
    errors['birthYear'] = `Birth year must be between 1900 and ${currentYear - 10}.`;
  }

  if (
    !Number.isFinite(values.currentWeightKg) ||
    values.currentWeightKg <= 20 ||
    values.currentWeightKg >= 500
  ) {
    errors['currentWeightKg'] = 'Current weight must be between 21 kg and 499 kg.';
  }

  if (
    !Number.isFinite(values.goalWeightKg) ||
    values.goalWeightKg <= 20 ||
    values.goalWeightKg >= 500
  ) {
    errors['goalWeightKg'] = 'Goal weight must be between 21 kg and 499 kg.';
  }

  if (!ISO_DATE_REGEX.test(values.targetDate)) {
    errors['targetDate'] = 'Target date must be in YYYY-MM-DD format.';
  } else {
    const [yearStr, monthStr, dayStr] = values.targetDate.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);
    const targetUtc = Date.UTC(year, month - 1, day);
    const parsed = new Date(targetUtc);
    const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());

    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      errors['targetDate'] = 'Enter a valid calendar date.';
    } else if (targetUtc <= todayUtc) {
      errors['targetDate'] = 'Target date must be in the future.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

const BARCODE_REGEX = /^[0-9A-Za-z-]{4,32}$/;

export function normalizeBarcodeInput(raw: string): string {
  return raw.replace(/\s+/g, '').trim();
}

export function isValidBarcode(raw: string): boolean {
  return BARCODE_REGEX.test(normalizeBarcodeInput(raw));
}

export interface ManualFoodFormValues {
  name: string;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  servingGrams: number;
}

export function validateManualFoodInput(values: ManualFoodFormValues): ValidationResult {
  const errors: Record<string, string> = {};

  if (values.name.trim().length === 0) {
    errors['name'] = 'Food name is required.';
  }
  if (!Number.isFinite(values.kcalPer100g) || values.kcalPer100g < 0 || values.kcalPer100g > 1500) {
    errors['kcalPer100g'] = 'Calories per 100 g must be between 0 and 1500.';
  }
  if (
    !Number.isFinite(values.proteinPer100g) ||
    values.proteinPer100g < 0 ||
    values.proteinPer100g > 100
  ) {
    errors['proteinPer100g'] = 'Protein per 100 g must be between 0 and 100.';
  }
  if (
    !Number.isFinite(values.carbsPer100g) ||
    values.carbsPer100g < 0 ||
    values.carbsPer100g > 100
  ) {
    errors['carbsPer100g'] = 'Carbs per 100 g must be between 0 and 100.';
  }
  if (!Number.isFinite(values.fatPer100g) || values.fatPer100g < 0 || values.fatPer100g > 100) {
    errors['fatPer100g'] = 'Fat per 100 g must be between 0 and 100.';
  }
  if (
    !Number.isFinite(values.servingGrams) ||
    values.servingGrams <= 0 ||
    values.servingGrams > 5000
  ) {
    errors['servingGrams'] = 'Serving size must be greater than 0 g.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
