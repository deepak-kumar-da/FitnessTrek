import { describe, expect, it } from 'vitest';
import {
  MIN_DAILY_KCAL_GOAL,
  buildRecipeImageUrl,
  buildUserDataExportCsv,
  calculateBmi,
  calculateBmr,
  calculateDailyCalorieGoal,
  calculateHealthyWeightRangeKg,
  calculateMacroSplit,
  calculateMealBudgets,
  calculateTdee,
  calculateWorkoutBurnKcal,
  cmToIn,
  estimateStepsBurnKcal,
  getWeekDates,
  inToCm,
  kgToLb,
  lbToKg,
  normalizeFoodSearchQuery,
  scaleFoodNutrition,
  scaleIngredientQuantity,
  scaleRecipeIngredients,
  scaleRecipeNutrition,
  shiftIsoDate,
  summarizeDailyTracker,
  summarizeDailyWorkouts,
} from './calorieMath';
import type { FoodLog, RecipeIngredient, WaterLog, WorkoutLog } from './types';

describe('calorieMath', () => {
  it('computes Mifflin-St Jeor BMR accurately for male, female, and other', () => {
    expect(
      calculateBmr({
        gender: 'male',
        weightKg: 80,
        heightCm: 180,
        birthYear: 1996,
        referenceYear: 2026,
      }),
    ).toBeCloseTo(1780, 5);

    expect(
      calculateBmr({
        gender: 'female',
        weightKg: 60,
        heightCm: 165,
        birthYear: 2000,
        referenceYear: 2026,
      }),
    ).toBeCloseTo(1340.25, 5);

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
      targetDate: '2027-03-13',
      activityLevel: 'moderate',
      today: new Date('2026-12-03T00:00:00Z'),
    });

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
      targetDate: '2026-12-13',
      activityLevel: 'sedentary',
      today: new Date('2026-12-03T00:00:00Z'),
    });

    expect(extremeCut.dailyKcalGoal).toBe(MIN_DAILY_KCAL_GOAL);
    expect(extremeCut.clampedToMinimum).toBe(true);
    expect(extremeCut.belowBmrWarning).toBe(true);

    const belowBmrNotClamped = calculateDailyCalorieGoal({
      gender: 'male',
      weightKg: 80,
      goalWeightKg: 70,
      heightCm: 180,
      birthYear: 1996,
      targetDate: '2027-02-01',
      activityLevel: 'moderate',
      today: new Date('2026-12-03T00:00:00Z'),
    });

    expect(belowBmrNotClamped.dailyKcalGoal).toBe(1476);
    expect(belowBmrNotClamped.clampedToMinimum).toBe(false);
    expect(belowBmrNotClamped.belowBmrWarning).toBe(true);
  });

  it('splits daily calorie goal into carbs, protein, and fat grams', () => {
    const macros = calculateMacroSplit(2000);
    expect(macros.carbsG).toBe(225);
    expect(macros.proteinG).toBe(125);
    expect(macros.fatG).toBe(67);
    expect(macros.carbsKcal + macros.proteinKcal + macros.fatKcal).toBeCloseTo(2003, -1);
  });

  it('computes 25/30/30/15 meal shares, food scaling, and daily tracker summary', () => {
    expect(calculateMealBudgets(2000)).toEqual({
      breakfast: 500,
      lunch: 600,
      dinner: 600,
      snacks: 300,
    });

    expect(
      scaleFoodNutrition({
        kcalPer100g: 265,
        proteinPer100g: 18.3,
        carbsPer100g: 1.2,
        fatPer100g: 20.8,
        servingG: 150,
        quantity: 2,
      }),
    ).toEqual({
      kcal: 795,
      protein: 54.9,
      carbs: 3.6,
      fat: 62.4,
    });

    const foodLogs: FoodLog[] = [
      {
        id: '1',
        user_id: 'u1',
        food_id: 'f1',
        recipe_id: null,
        logged_at: '2026-12-03',
        meal_type: 'breakfast',
        quantity: 1,
        name: 'Oats',
        kcal: 320,
        protein: 11,
        carbs: 54,
        fat: 6,
        serving: '80 g',
        created_at: '2026-12-03T08:00:00Z',
        updated_at: '2026-12-03T08:00:00Z',
        deleted_at: null,
      },
      {
        id: '2',
        user_id: 'u1',
        food_id: 'f2',
        recipe_id: null,
        logged_at: '2026-12-03',
        meal_type: 'lunch',
        quantity: 1,
        name: 'Deleted item',
        kcal: 999,
        protein: 10,
        carbs: 10,
        fat: 10,
        serving: '100 g',
        created_at: '2026-12-03T12:00:00Z',
        updated_at: '2026-12-03T12:00:00Z',
        deleted_at: '2026-12-03T12:05:00Z',
      },
    ];
    const waterLogs: WaterLog[] = [
      {
        id: 'w1',
        user_id: 'u1',
        logged_at: '2026-12-03',
        amount_ml: 250,
        created_at: '2026-12-03T09:00:00Z',
        updated_at: '2026-12-03T09:00:00Z',
        deleted_at: null,
      },
    ];

    const summary = summarizeDailyTracker({
      dailyKcalGoal: 2000,
      foodLogs,
      burnedKcal: 250,
      waterLogs,
    });

    expect(summary.eatenKcal).toBe(320);
    expect(summary.burnedKcal).toBe(250);
    expect(summary.remainingKcal).toBe(1930);
    expect(summary.waterMl).toBe(250);
    expect(summary.mealCalories.breakfast).toBe(320);
  });

  it('generates Monday-Sunday week dates and normalizes food search queries', () => {
    const week = getWeekDates('2026-12-03', '2026-12-03');
    expect(week).toHaveLength(7);
    expect(week[0]?.iso).toBe('2026-11-30');
    expect(week[3]?.isSelected).toBe(true);
    expect(week[3]?.isToday).toBe(true);
    expect(week[6]?.iso).toBe('2026-12-06');
    expect(shiftIsoDate('2026-12-03', -7)).toBe('2026-11-26');
    expect(normalizeFoodSearchQuery('  Paneer, Butter! ')).toBe('paneer butter');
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

  it('computes MET workout burn matching hand formula across 3 workouts', () => {
    // Workout 1: Running 6 mph (MET 9.8), 70 kg, 30 min = 9.8 * 70 * 0.5 = 343.0 kcal
    expect(calculateWorkoutBurnKcal({ met: 9.8, weightKg: 70, durationMinutes: 30 })).toBeCloseTo(
      343,
      1,
    );

    // Workout 2: Walking brisk 3.5 mph (MET 4.3), 72 kg, 45 min = 4.3 * 72 * 0.75 = 232.2 kcal
    expect(calculateWorkoutBurnKcal({ met: 4.3, weightKg: 72, durationMinutes: 45 })).toBeCloseTo(
      232.2,
      1,
    );

    // Workout 3: Hatha yoga (MET 2.5), 64 kg, 60 min = 2.5 * 64 * 1.0 = 160.0 kcal
    expect(calculateWorkoutBurnKcal({ met: 2.5, weightKg: 64, durationMinutes: 60 })).toBeCloseTo(
      160,
      1,
    );
  });

  it('summarizes daily workouts, steps, and burned calories while ignoring soft-deleted rows', () => {
    expect(estimateStepsBurnKcal(7000, 70)).toBe(280);

    const workoutLogs: WorkoutLog[] = [
      {
        id: 'wo-1',
        user_id: 'u1',
        workout_catalog_id: 'cat-1',
        name: 'Running, 6 mph (10 min/mile)',
        category: 'Running',
        met: 9.8,
        duration_minutes: 30,
        burned_kcal: 343,
        steps: null,
        logged_at: '2026-12-03',
        created_at: '2026-12-03T07:00:00Z',
        updated_at: '2026-12-03T07:00:00Z',
        deleted_at: null,
      },
      {
        id: 'wo-steps',
        user_id: 'u1',
        workout_catalog_id: null,
        name: 'Daily Steps',
        category: 'Steps',
        met: 0,
        duration_minutes: 0,
        burned_kcal: 200,
        steps: 5000,
        logged_at: '2026-12-03',
        created_at: '2026-12-03T18:00:00Z',
        updated_at: '2026-12-03T18:00:00Z',
        deleted_at: null,
      },
      {
        id: 'wo-del',
        user_id: 'u1',
        workout_catalog_id: null,
        name: 'Deleted Workout',
        category: 'Cycling',
        met: 8,
        duration_minutes: 20,
        burned_kcal: 200,
        steps: null,
        logged_at: '2026-12-03',
        created_at: '2026-12-03T08:00:00Z',
        updated_at: '2026-12-03T08:00:00Z',
        deleted_at: '2026-12-03T08:05:00Z',
      },
    ];

    expect(summarizeDailyWorkouts(workoutLogs)).toEqual({
      totalBurnedKcal: 543,
      totalDurationMinutes: 30,
      totalSteps: 5000,
      workoutCount: 1,
    });
  });

  it('halves every ingredient when scaling servings from 4 to 2 and builds storage image URLs', () => {
    expect(scaleIngredientQuantity(200, 4, 2)).toBe(100);
    expect(scaleIngredientQuantity(3, 4, 2)).toBe(1.5);
    expect(scaleIngredientQuantity(null, 4, 2)).toBeNull();

    const ingredients: RecipeIngredient[] = [
      {
        id: 'ing-1',
        recipe_id: 'rec-1',
        food_id: null,
        name: 'Paneer',
        quantity: 2,
        unit: 'cups',
        grams: 400,
        sort_order: 0,
      },
      {
        id: 'ing-2',
        recipe_id: 'rec-1',
        food_id: null,
        name: 'Olive Oil',
        quantity: 1,
        unit: 'tbsp',
        grams: 14,
        sort_order: 1,
      },
      {
        id: 'ing-3',
        recipe_id: 'rec-1',
        food_id: null,
        name: 'Garam Masala',
        quantity: null,
        unit: null,
        grams: 6,
        sort_order: 2,
      },
    ];

    const scaled = scaleRecipeIngredients(ingredients, 4, 2);
    expect(scaled[0]).toMatchObject({
      scaledQuantity: 1,
      scaledGrams: 200,
      displayText: '1 cups Paneer (200 g)',
    });
    expect(scaled[1]).toMatchObject({
      scaledQuantity: 0.5,
      scaledGrams: 7,
      displayText: '0.5 tbsp Olive Oil (7 g)',
    });
    expect(scaled[2]).toMatchObject({
      scaledQuantity: null,
      scaledGrams: 3,
      displayText: '3 g Garam Masala',
    });

    expect(
      scaleRecipeNutrition(
        {
          kcal_per_serving: 420,
          protein_per_serving: 28.4,
          carbs_per_serving: 32.1,
          fat_per_serving: 18.2,
        },
        1.5,
      ),
    ).toEqual({
      kcal: 630,
      protein: 42.6,
      carbs: 48.2,
      fat: 27.3,
    });

    expect(buildRecipeImageUrl('https://demo.supabase.co/', 'foodcom/123/thumb.jpg')).toBe(
      'https://demo.supabase.co/storage/v1/object/public/recipe-images/foodcom/123/thumb.jpg',
    );
    expect(buildRecipeImageUrl('https://demo.supabase.co', null)).toBeNull();
  });

  it('computes BMI categories, healthy weight ranges, and escaped CSV export', () => {
    expect(calculateBmi(70, 175)).toEqual({ bmi: 22.9, category: 'Normal' });
    expect(calculateBmi(52, 175)).toEqual({ bmi: 17.0, category: 'Underweight' });
    expect(calculateBmi(85, 175)).toEqual({ bmi: 27.8, category: 'Overweight' });
    expect(calculateBmi(100, 175)).toEqual({ bmi: 32.7, category: 'Obese' });
    expect(calculateHealthyWeightRangeKg(175)).toEqual({ minKg: 56.7, maxKg: 76.3 });

    const csv = buildUserDataExportCsv({
      profile: {
        id: 'u1',
        gender: 'male',
        height_cm: 175,
        birth_year: 1998,
        start_weight_kg: 72,
        goal_weight_kg: 68,
        target_date: '2027-03-01',
        activity_level: 'moderate',
        units: 'metric',
        daily_kcal_goal: 2100,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
        deleted_at: null,
      },
      foodLogs: [
        {
          id: 'f1',
          user_id: 'u1',
          food_id: 'food-1',
          recipe_id: null,
          logged_at: '2026-12-03',
          meal_type: 'lunch',
          quantity: 1,
          name: 'Paneer, "Grilled"',
          kcal: 420,
          protein: 28,
          carbs: 14,
          fat: 26,
          serving: '1 bowl',
          created_at: '2026-12-03T12:00:00Z',
          updated_at: '2026-12-03T12:00:00Z',
          deleted_at: null,
        },
      ],
      workoutLogs: [],
      waterLogs: [],
      weightLogs: [],
    });

    expect(csv).toContain('record_type,id,date,name_or_meal');
    expect(csv).toContain('profile,u1,2027-03-01');
    expect(csv).toContain('"lunch: Paneer, ""Grilled"""');
  });
});
