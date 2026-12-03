import { AppError } from './errors';
import type {
  ActivityLevel,
  CalorieGoalResult,
  Gender,
  MacroSplitRatio,
  MacroTargets,
} from './types';

export const MIN_DAILY_KCAL_GOAL = 1200;
export const KCAL_PER_KG_BODY_WEIGHT = 7700;

export const ACTIVITY_MULTIPLIERS: Readonly<Record<ActivityLevel, number>> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const ACTIVITY_LABELS: Readonly<Record<ActivityLevel, string>> = {
  sedentary: 'Sedentary (desk job, little exercise)',
  light: 'Light (1–3 days/week)',
  moderate: 'Moderate (3–5 days/week)',
  active: 'Active (6–7 days/week)',
  very_active: 'Very active (physical job or 2x/day)',
};

export const DEFAULT_MACRO_SPLIT: MacroSplitRatio = {
  carbsPct: 0.45,
  proteinPct: 0.25,
  fatPct: 0.3,
};

export interface BmrInput {
  gender: Gender;
  weightKg: number;
  heightCm: number;
  birthYear: number;
  referenceYear?: number;
}

export interface DailyCalorieGoalInput extends BmrInput {
  goalWeightKg: number;
  targetDate: string; // YYYY-MM-DD
  activityLevel: ActivityLevel;
  today?: Date;
  macroSplit?: MacroSplitRatio;
}

const MS_PER_DAY = 86_400_000;

function parseIsoDateUtc(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new AppError(`Invalid target date format: ${dateStr}`, {
      code: 'VALIDATION_ERROR',
      userMessage: 'Please enter a valid target date in YYYY-MM-DD format.',
    });
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new AppError(`Non-existent calendar date: ${dateStr}`, {
      code: 'VALIDATION_ERROR',
      userMessage: 'Please enter a real calendar date.',
    });
  }

  return parsed;
}

/**
 * Mifflin-St Jeor equation for Resting Basal Metabolic Rate (kcal/day).
 * Uses the midpoint (-78) between male (+5) and female (-161) for 'other'.
 */
export function calculateBmr(input: BmrInput): number {
  const currentYear = input.referenceYear ?? new Date().getUTCFullYear();
  if (input.weightKg <= 0 || input.heightCm <= 0) {
    throw new AppError('Weight and height must be positive numbers', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Weight and height must be greater than zero.',
    });
  }
  if (input.birthYear < 1900 || input.birthYear > currentYear) {
    throw new AppError(`Invalid birth year: ${input.birthYear}`, {
      code: 'VALIDATION_ERROR',
      userMessage: 'Please enter a valid birth year.',
    });
  }

  const age = Math.max(10, Math.min(120, currentYear - input.birthYear));
  const sexOffset = input.gender === 'male' ? 5 : input.gender === 'female' ? -161 : -78;
  return 10 * input.weightKg + 6.25 * input.heightCm - 5 * age + sexOffset;
}

/**
 * Total Daily Energy Expenditure = BMR * activity multiplier.
 */
export function calculateTdee(bmr: number, activityLevel: ActivityLevel): number {
  if (bmr <= 0) {
    throw new AppError('BMR must be positive', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Could not compute energy expenditure from invalid BMR.',
    });
  }
  return bmr * ACTIVITY_MULTIPLIERS[activityLevel];
}

/**
 * Splits a daily calorie budget into grams and calories for carbs (4 kcal/g),
 * protein (4 kcal/g), and fat (9 kcal/g).
 */
export function calculateMacroSplit(
  dailyKcalGoal: number,
  split: MacroSplitRatio = DEFAULT_MACRO_SPLIT,
): MacroTargets {
  const totalPct = split.carbsPct + split.proteinPct + split.fatPct;
  if (Math.abs(totalPct - 1) > 0.01) {
    throw new AppError(`Macro split percentages must sum to 1 (got ${totalPct})`, {
      code: 'VALIDATION_ERROR',
      userMessage: 'Macro percentages must add up to 100%.',
    });
  }

  const carbsG = Math.round((dailyKcalGoal * split.carbsPct) / 4);
  const proteinG = Math.round((dailyKcalGoal * split.proteinPct) / 4);
  const fatG = Math.round((dailyKcalGoal * split.fatPct) / 9);

  return {
    carbsG,
    proteinG,
    fatG,
    carbsKcal: carbsG * 4,
    proteinKcal: proteinG * 4,
    fatKcal: fatG * 9,
  };
}

/**
 * Computes BMR, TDEE, daily calorie budget from goal weight and target date,
 * safety floor (>= 1200 kcal/day), below-BMR warning flag, and macro targets.
 */
export function calculateDailyCalorieGoal(input: DailyCalorieGoalInput): CalorieGoalResult {
  if (input.goalWeightKg <= 0) {
    throw new AppError('Goal weight must be positive', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Goal weight must be greater than zero.',
    });
  }

  const today = input.today ?? new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const targetUtc = parseIsoDateUtc(input.targetDate).getTime();

  const bmrRaw = calculateBmr({
    gender: input.gender,
    weightKg: input.weightKg,
    heightCm: input.heightCm,
    birthYear: input.birthYear,
    referenceYear: input.referenceYear ?? today.getUTCFullYear(),
  });
  const tdeeRaw = calculateTdee(bmrRaw, input.activityLevel);

  const daysRemaining = Math.max(1, Math.ceil((targetUtc - todayUtc) / MS_PER_DAY));
  const weightDeltaKg = input.goalWeightKg - input.weightKg;
  const dailyDeltaKcal = (weightDeltaKg * KCAL_PER_KG_BODY_WEIGHT) / daysRemaining;

  const uncappedGoalKcal = Math.round(tdeeRaw + dailyDeltaKcal);
  const dailyKcalGoal = Math.max(MIN_DAILY_KCAL_GOAL, uncappedGoalKcal);
  const bmr = Math.round(bmrRaw);
  const tdee = Math.round(tdeeRaw);

  return {
    bmr,
    tdee,
    daysRemaining,
    uncappedGoalKcal,
    dailyKcalGoal,
    clampedToMinimum: uncappedGoalKcal < MIN_DAILY_KCAL_GOAL,
    belowBmrWarning: dailyKcalGoal < bmr,
    macros: calculateMacroSplit(dailyKcalGoal, input.macroSplit ?? DEFAULT_MACRO_SPLIT),
  };
}

export function kgToLb(kg: number): number {
  return kg * 2.2046226218;
}

export function lbToKg(lb: number): number {
  return lb / 2.2046226218;
}

export function cmToIn(cm: number): number {
  return cm / 2.54;
}

export function inToCm(inches: number): number {
  return inches * 2.54;
}

export function mlToFlOz(ml: number): number {
  return ml / 29.5735295625;
}

export function flOzToMl(flOz: number): number {
  return flOz * 29.5735295625;
}
