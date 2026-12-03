import { describe, expect, it } from 'vitest';
import {
  MIN_DAILY_KCAL_GOAL,
  calculateBmr,
  calculateDailyCalorieGoal,
  calculateMacroSplit,
  calculateTdee,
  cmToIn,
  inToCm,
  kgToLb,
  lbToKg,
} from './calorieMath';

describe('calorieMath', () => {
  it('computes Mifflin-St Jeor BMR accurately for male, female, and other', () => {
    // Male: 30 yrs, 80 kg, 180 cm -> 800 + 1125 - 150 + 5 = 1780
    expect(
      calculateBmr({
        gender: 'male',
        weightKg: 80,
        heightCm: 180,
        birthYear: 1996,
        referenceYear: 2026,
      }),
    ).toBeCloseTo(1780, 5);

    // Female: 26 yrs, 60 kg, 165 cm -> 600 + 1031.25 - 130 - 161 = 1340.25
    expect(
      calculateBmr({
        gender: 'female',
        weightKg: 60,
        heightCm: 165,
        birthYear: 2000,
        referenceYear: 2026,
      }),
    ).toBeCloseTo(1340.25, 5);

    // Other: midpoint (-78) -> 600 + 1031.25 - 130 - 78 = 1423.25
    expect(
      calculateBmr({
        gender: 'other',
        weightKg: 60,
        heightCm: 165,
        birthYear: 2000,
        referenceYear: 2026,
      }),
    ).toBeCloseTo(1423.25, 5);
  });

  it('computes TDEE across activity multipliers', () => {
    expect(calculateTdee(1780, 'sedentary')).toBeCloseTo(2136, 5);
    expect(calculateTdee(1780, 'moderate')).toBeCloseTo(2759, 5);
    expect(calculateTdee(1780, 'very_active')).toBeCloseTo(3382, 5);
  });

  it('computes daily calorie goal from goal weight and target date', () => {
    const result = calculateDailyCalorieGoal({
      gender: 'male',
      weightKg: 80,
      goalWeightKg: 75,
      heightCm: 180,
      birthYear: 1996,
      targetDate: '2027-03-13', // 100 days after 2026-12-03
      activityLevel: 'moderate',
      today: new Date('2026-12-03T00:00:00Z'),
    });

    // BMR = 1780, TDEE = 2759, delta = -5 * 7700 / 100 = -385 -> 2374
    expect(result.bmr).toBe(1780);
    expect(result.tdee).toBe(2759);
    expect(result.daysRemaining).toBe(100);
    expect(result.dailyKcalGoal).toBe(2374);
    expect(result.clampedToMinimum).toBe(false);
    expect(result.belowBmrWarning).toBe(false);
  });

  it('never drops daily calorie goal below 1200 kcal and flags below-BMR warning', () => {
    const extremeCut = calculateDailyCalorieGoal({
      gender: 'male',
      weightKg: 95,
      goalWeightKg: 70,
      heightCm: 180,
      birthYear: 1996,
      targetDate: '2026-12-13', // 10 days -> huge deficit
      activityLevel: 'sedentary',
      today: new Date('2026-12-03T00:00:00Z'),
    });

    expect(extremeCut.dailyKcalGoal).toBe(MIN_DAILY_KCAL_GOAL);
    expect(extremeCut.clampedToMinimum).toBe(true);
    expect(extremeCut.belowBmrWarning).toBe(true);

    // Moderate cut that is >= 1200 but still below BMR (e.g., BMR=1780, goal=1500)
    const belowBmrNotClamped = calculateDailyCalorieGoal({
      gender: 'male',
      weightKg: 80,
      goalWeightKg: 70,
      heightCm: 180,
      birthYear: 1996,
      targetDate: '2027-02-01', // 60 days -> -77000/60 = -1283 -> 2759 - 1283 = 1476 (< 1780 BMR)
      activityLevel: 'moderate',
      today: new Date('2026-12-03T00:00:00Z'),
    });

    expect(belowBmrNotClamped.dailyKcalGoal).toBe(1476);
    expect(belowBmrNotClamped.clampedToMinimum).toBe(false);
    expect(belowBmrNotClamped.belowBmrWarning).toBe(true);
  });

  it('splits daily calorie goal into carbs, protein, and fat grams', () => {
    const macros = calculateMacroSplit(2000);
    expect(macros.carbsG).toBe(225); // 900 / 4
    expect(macros.proteinG).toBe(125); // 500 / 4
    expect(macros.fatG).toBe(67); // round(600 / 9)
    expect(macros.carbsKcal + macros.proteinKcal + macros.fatKcal).toBeCloseTo(2003, -1);
  });

  it('throws validation errors for invalid inputs', () => {
    expect(() =>
      calculateBmr({ gender: 'male', weightKg: 0, heightCm: 180, birthYear: 1995 }),
    ).toThrow();
    expect(() =>
      calculateMacroSplit(2000, { carbsPct: 0.5, proteinPct: 0.5, fatPct: 0.2 }),
    ).toThrow();
    expect(() =>
      calculateDailyCalorieGoal({
        gender: 'female',
        weightKg: 60,
        goalWeightKg: 58,
        heightCm: 165,
        birthYear: 1998,
        targetDate: '2026-02-30',
        activityLevel: 'light',
      }),
    ).toThrow();
  });

  it('converts metric and imperial units reversibly', () => {
    expect(lbToKg(kgToLb(72.5))).toBeCloseTo(72.5, 4);
    expect(inToCm(cmToIn(175))).toBeCloseTo(175, 4);
  });
});
