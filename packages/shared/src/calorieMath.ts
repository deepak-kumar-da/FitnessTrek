import { AppError } from './errors';
import type {
  ActivityLevel,
  BmiCategory,
  CalorieGoalResult,
  CoachResponse,
  CoachTip,
  DailyTrackerSummary,
  DailyWorkoutSummary,
  FoodItem,
  FoodLog,
  Gender,
  MacroSplitRatio,
  MacroTargets,
  MealType,
  ProgressSeriesPoint,
  Recipe,
  RecommendedRecipeItem,
  UserExportPayload,
  WaterLog,
  WeekDayItem,
  WeightPredictionResult,
  WorkoutLog,
} from './types';

export const WORKOUT_CATEGORIES = [
  'All',
  'Running',
  'Walking',
  'Cycling',
  'Strength & Conditioning',
  'HIIT & Cardio',
  'Swimming',
  'Yoga & Flexibility',
  'Sports',
  'Dance',
  'Hiking & Outdoor',
  'Winter & Skates',
  'Daily & Home',
] as const;

export const CUSTOM_WORKOUT_CATEGORIES = [
  'Running',
  'Walking',
  'Cycling',
  'Strength & Conditioning',
  'HIIT & Cardio',
  'Swimming',
  'Yoga & Flexibility',
  'Sports',
  'Dance',
  'Custom',
] as const;

export const DEFAULT_DAILY_STEP_GOAL = 8000;

export const MIN_DAILY_KCAL_GOAL = 1200;
export const KCAL_PER_KG_BODY_WEIGHT = 7700;
export const WATER_GLASS_ML = 250;
export const DEFAULT_DAILY_WATER_GOAL_ML = 2000;

export const MEAL_TYPES: readonly MealType[] = ['breakfast', 'lunch', 'dinner', 'snacks'];

export const MEAL_CALORIE_SHARES: Readonly<Record<MealType, number>> = {
  breakfast: 0.25,
  lunch: 0.3,
  dinner: 0.3,
  snacks: 0.15,
};

export const MEAL_LABELS: Readonly<Record<MealType, string>> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snacks: 'Snacks',
};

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

export interface ScaleNutritionInput {
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  servingG: number;
  quantity: number;
}

export interface ScaledNutrition {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

const MS_PER_DAY = 86_400_000;
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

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

export function formatIsoDateLocal(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const base = parseIsoDateUtc(isoDate);
  const shifted = new Date(base.getTime() + deltaDays * MS_PER_DAY);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Returns the 7-day Monday..Sunday week strip containing selectedIsoDate.
 */
export function getWeekDates(
  selectedIsoDate: string,
  todayIsoDate: string = formatIsoDateLocal(),
): WeekDayItem[] {
  const anchor = parseIsoDateUtc(selectedIsoDate);
  const dayOfWeek = anchor.getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mondayMs = anchor.getTime() + offsetFromMonday * MS_PER_DAY;

  const days: WeekDayItem[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(mondayMs + i * MS_PER_DAY);
    const iso = d.toISOString().slice(0, 10);
    days.push({
      iso,
      weekdayLabel: WEEKDAY_SHORT[d.getUTCDay()] ?? 'Day',
      dayNumber: d.getUTCDate(),
      isToday: iso === todayIsoDate,
      isSelected: iso === selectedIsoDate,
    });
  }
  return days;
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

export function calculateMealBudgets(dailyKcalGoal: number): Record<MealType, number> {
  return {
    breakfast: Math.round(dailyKcalGoal * MEAL_CALORIE_SHARES.breakfast),
    lunch: Math.round(dailyKcalGoal * MEAL_CALORIE_SHARES.lunch),
    dinner: Math.round(dailyKcalGoal * MEAL_CALORIE_SHARES.dinner),
    snacks: Math.round(dailyKcalGoal * MEAL_CALORIE_SHARES.snacks),
  };
}

export function scaleFoodNutrition(input: ScaleNutritionInput): ScaledNutrition {
  if (input.servingG <= 0 || input.quantity <= 0) {
    throw new AppError('Serving grams and quantity must be positive', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Serving size and quantity must be greater than zero.',
    });
  }
  const factor = (input.servingG / 100) * input.quantity;
  return {
    kcal: Math.round(input.kcalPer100g * factor),
    protein: Number((input.proteinPer100g * factor).toFixed(1)),
    carbs: Number((input.carbsPer100g * factor).toFixed(1)),
    fat: Number((input.fatPer100g * factor).toFixed(1)),
  };
}

export function summarizeDailyTracker(input: {
  dailyKcalGoal: number;
  foodLogs: readonly FoodLog[];
  burnedKcal: number;
  waterLogs: readonly WaterLog[];
}): DailyTrackerSummary {
  const mealCalories: Record<MealType, number> = {
    breakfast: 0,
    lunch: 0,
    dinner: 0,
    snacks: 0,
  };

  let eatenKcal = 0;
  let carbsG = 0;
  let proteinG = 0;
  let fatG = 0;

  for (const log of input.foodLogs) {
    if (log.deleted_at !== null) {
      continue;
    }
    eatenKcal += log.kcal;
    carbsG += log.carbs;
    proteinG += log.protein;
    fatG += log.fat;
    mealCalories[log.meal_type] += log.kcal;
  }

  let waterMl = 0;
  for (const water of input.waterLogs) {
    if (water.deleted_at !== null) {
      continue;
    }
    waterMl += water.amount_ml;
  }

  const roundedEaten = Math.round(eatenKcal);
  const roundedBurned = Math.round(input.burnedKcal);

  return {
    goalKcal: input.dailyKcalGoal,
    eatenKcal: roundedEaten,
    burnedKcal: roundedBurned,
    remainingKcal: Math.round(input.dailyKcalGoal - roundedEaten + roundedBurned),
    carbsG: Number(carbsG.toFixed(1)),
    proteinG: Number(proteinG.toFixed(1)),
    fatG: Number(fatG.toFixed(1)),
    macroTargets: calculateMacroSplit(input.dailyKcalGoal),
    waterMl,
    mealCalories: {
      breakfast: Math.round(mealCalories.breakfast),
      lunch: Math.round(mealCalories.lunch),
      dinner: Math.round(mealCalories.dinner),
      snacks: Math.round(mealCalories.snacks),
    },
    mealBudgets: calculateMealBudgets(input.dailyKcalGoal),
  };
}

export function normalizeFoodSearchQuery(rawQuery: string): string {
  return rawQuery
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

export interface WorkoutBurnInput {
  met: number;
  weightKg: number;
  durationMinutes: number;
}

/**
 * Calculates calories burned using the Compendium MET formula:
 * calories burned = MET * weight_kg * (duration_minutes / 60).
 */
export function calculateWorkoutBurnKcal(input: WorkoutBurnInput): number {
  if (!Number.isFinite(input.met) || input.met < 0) {
    throw new AppError('MET value must be zero or positive', {
      code: 'VALIDATION_ERROR',
      userMessage: 'MET value must be greater than or equal to 0.',
    });
  }
  if (!Number.isFinite(input.weightKg) || input.weightKg <= 0) {
    throw new AppError('Weight must be positive to compute workout burn', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Weight must be greater than zero.',
    });
  }
  if (!Number.isFinite(input.durationMinutes) || input.durationMinutes < 0) {
    throw new AppError('Workout duration must be zero or positive', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Duration cannot be negative.',
    });
  }

  const hours = input.durationMinutes / 60;
  return Number((input.met * input.weightKg * hours).toFixed(1));
}

/**
 * Estimates walking calories burned from daily step count scaled by body weight.
 * Baseline is ~0.04 kcal/step at 70 kg.
 */
export function estimateStepsBurnKcal(steps: number, weightKg: number): number {
  if (!Number.isFinite(steps) || steps < 0) {
    throw new AppError('Steps must be zero or positive', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Step count cannot be negative.',
    });
  }
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    throw new AppError('Weight must be positive to estimate step burn', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Weight must be greater than zero.',
    });
  }
  return Math.round(steps * 0.04 * (weightKg / 70));
}

export function summarizeDailyWorkouts(logs: readonly WorkoutLog[]): DailyWorkoutSummary {
  let totalBurnedKcal = 0;
  let totalDurationMinutes = 0;
  let totalSteps = 0;
  let workoutCount = 0;

  for (const log of logs) {
    if (log.deleted_at !== null) {
      continue;
    }
    totalBurnedKcal += log.burned_kcal;
    totalDurationMinutes += log.duration_minutes;
    totalSteps += log.steps ?? 0;
    if (log.duration_minutes > 0 || log.category !== 'Steps') {
      workoutCount += 1;
    }
  }

  return {
    totalBurnedKcal: Number(totalBurnedKcal.toFixed(1)),
    totalDurationMinutes,
    totalSteps,
    workoutCount,
  };
}

export const RECIPE_PAGE_SIZE = 20;
export const RECIPE_IMAGE_BUCKET = 'recipe-images';

export const RECIPE_DIET_FILTERS = [
  'vegetarian',
  'vegan',
  'gluten-free',
  'dairy-free',
  'high-protein',
  'low-carb',
  'keto',
  'healthy',
] as const;

export const RECIPE_MEAL_FILTERS = [
  'breakfast',
  'lunch',
  'dinner',
  'snacks',
  'main-dish',
  'desserts',
] as const;

export const RECIPE_ENERGY_FILTERS: readonly {
  id: 'all' | 'under_300' | '300_600' | 'over_600';
  label: string;
}[] = [
  { id: 'all', label: 'All kcal' },
  { id: 'under_300', label: '< 300 kcal' },
  { id: '300_600', label: '300–600 kcal' },
  { id: 'over_600', label: '> 600 kcal' },
];

export function scaleIngredientQuantity(
  baseValue: number | null,
  baseServings: number,
  targetServings: number,
): number | null {
  if (baseValue === null) {
    return null;
  }
  if (!Number.isFinite(baseServings) || baseServings <= 0) {
    throw new AppError('Base servings must be positive', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Recipe servings must be greater than zero.',
    });
  }
  if (!Number.isFinite(targetServings) || targetServings <= 0) {
    throw new AppError('Target servings must be positive', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Selected servings must be greater than zero.',
    });
  }
  return Number(((baseValue * targetServings) / baseServings).toFixed(2));
}

export function formatScaledAmount(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : String(Number(amount.toFixed(2)));
}

export interface RecipeIngredientLike {
  id: string;
  recipe_id: string;
  food_id: string | null;
  name: string;
  quantity: number | null;
  unit: string | null;
  grams: number | null;
  sort_order: number;
}

export function scaleRecipeIngredients<T extends RecipeIngredientLike>(
  ingredients: readonly T[],
  baseServings: number,
  targetServings: number,
): Array<
  T & {
    scaledQuantity: number | null;
    scaledGrams: number | null;
    displayText: string;
  }
> {
  return ingredients.map((ingredient) => {
    const scaledQuantity = scaleIngredientQuantity(
      ingredient.quantity,
      baseServings,
      targetServings,
    );
    const scaledGrams = scaleIngredientQuantity(ingredient.grams, baseServings, targetServings);

    let prefix = '';
    if (scaledQuantity !== null) {
      prefix = ingredient.unit
        ? `${formatScaledAmount(scaledQuantity)} ${ingredient.unit} `
        : `${formatScaledAmount(scaledQuantity)} `;
    } else if (scaledGrams !== null) {
      prefix = `${formatScaledAmount(scaledGrams)} g `;
    }

    const suffix =
      scaledQuantity !== null && scaledGrams !== null
        ? ` (${formatScaledAmount(scaledGrams)} g)`
        : '';

    return {
      ...ingredient,
      scaledQuantity,
      scaledGrams,
      displayText: `${prefix}${ingredient.name}${suffix}`.trim(),
    };
  });
}

export function scaleRecipeNutrition(
  recipe: {
    kcal_per_serving: number;
    protein_per_serving: number;
    carbs_per_serving: number;
    fat_per_serving: number;
  },
  servingsCount: number,
): ScaledNutrition {
  if (!Number.isFinite(servingsCount) || servingsCount <= 0) {
    throw new AppError('Servings count must be positive', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Servings must be greater than zero.',
    });
  }

  return {
    kcal: Math.round(recipe.kcal_per_serving * servingsCount),
    protein: Number((recipe.protein_per_serving * servingsCount).toFixed(1)),
    carbs: Number((recipe.carbs_per_serving * servingsCount).toFixed(1)),
    fat: Number((recipe.fat_per_serving * servingsCount).toFixed(1)),
  };
}

export function buildRecipeImageUrl(
  supabaseUrl: string | undefined,
  storagePath: string | null | undefined,
): string | null {
  const cleanedPath = (storagePath ?? '').trim().replace(/^\/+/, '');
  if (!cleanedPath) {
    return null;
  }
  if (/^https?:\/\//i.test(cleanedPath)) {
    return cleanedPath;
  }
  const base = (supabaseUrl ?? '').trim().replace(/\/+$/, '');
  if (!base) {
    return null;
  }
  return `${base}/storage/v1/object/public/${RECIPE_IMAGE_BUCKET}/${cleanedPath}`;
}

export function calculateBmi(
  weightKg: number,
  heightCm: number,
): { bmi: number; category: BmiCategory } {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(heightCm) || heightCm <= 0) {
    throw new AppError('Weight and height must be positive to compute BMI', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Weight and height must be greater than zero.',
    });
  }

  const heightMeters = heightCm / 100;
  const bmi = Number((weightKg / (heightMeters * heightMeters)).toFixed(1));

  let category: BmiCategory = 'Obese';
  if (bmi < 18.5) {
    category = 'Underweight';
  } else if (bmi < 25) {
    category = 'Normal';
  } else if (bmi < 30) {
    category = 'Overweight';
  }

  return { bmi, category };
}

export function calculateHealthyWeightRangeKg(heightCm: number): { minKg: number; maxKg: number } {
  if (!Number.isFinite(heightCm) || heightCm <= 0) {
    throw new AppError('Height must be positive', {
      code: 'VALIDATION_ERROR',
      userMessage: 'Height must be greater than zero.',
    });
  }
  const heightMeters = heightCm / 100;
  const h2 = heightMeters * heightMeters;
  return {
    minKg: Number((18.5 * h2).toFixed(1)),
    maxKg: Number((24.9 * h2).toFixed(1)),
  };
}

export function formatCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvRow(cells: readonly unknown[]): string {
  return cells.map(formatCsvCell).join(',');
}

/**
 * Serializes user profile and active/soft-deleted nutrition, workout, water, and weight
 * logs into a clean unified CSV document with section identifiers.
 */
export function buildUserDataExportCsv(data: UserExportPayload): string {
  const lines: string[] = [
    toCsvRow([
      'record_type',
      'id',
      'date',
      'name_or_meal',
      'category_or_serving',
      'quantity',
      'kcal',
      'protein_g',
      'carbs_g',
      'fat_g',
      'duration_min',
      'steps',
      'water_ml',
      'weight_kg',
      'notes',
    ]),
  ];

  if (data.profile) {
    lines.push(
      toCsvRow([
        'profile',
        data.profile.id,
        data.profile.target_date,
        `gender:${data.profile.gender}`,
        `activity:${data.profile.activity_level}`,
        '',
        data.profile.daily_kcal_goal,
        '',
        '',
        '',
        '',
        '',
        '',
        data.profile.start_weight_kg,
        `goal_kg=${data.profile.goal_weight_kg};height_cm=${data.profile.height_cm};units=${data.profile.units}`,
      ]),
    );
  }

  for (const log of data.foodLogs) {
    if (log.deleted_at !== null) {
      continue;
    }
    lines.push(
      toCsvRow([
        'food_log',
        log.id,
        log.logged_at,
        `${log.meal_type}: ${log.name}`,
        log.serving,
        log.quantity,
        log.kcal,
        log.protein,
        log.carbs,
        log.fat,
        '',
        '',
        '',
        '',
        '',
      ]),
    );
  }

  for (const workout of data.workoutLogs) {
    if (workout.deleted_at !== null) {
      continue;
    }
    lines.push(
      toCsvRow([
        'workout_log',
        workout.id,
        workout.logged_at,
        workout.name,
        workout.category,
        '',
        workout.burned_kcal,
        '',
        '',
        '',
        workout.duration_minutes,
        workout.steps ?? '',
        '',
        '',
        `met=${workout.met}`,
      ]),
    );
  }

  for (const water of data.waterLogs) {
    if (water.deleted_at !== null) {
      continue;
    }
    lines.push(
      toCsvRow([
        'water_log',
        water.id,
        water.logged_at,
        'Water',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        water.amount_ml,
        '',
        '',
      ]),
    );
  }

  for (const weight of data.weightLogs) {
    if (weight.deleted_at !== null) {
      continue;
    }
    lines.push(
      toCsvRow([
        'weight_log',
        weight.id,
        weight.logged_at,
        'Weight',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        weight.weight_kg,
        '',
      ]),
    );
  }

  return `${lines.join('\n')}\n`;
}

export interface ManualFoodItemInput {
  id?: string;
  barcode?: string | null;
  name: string;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  defaultServingG: number;
  servingLabel?: string;
  source?: string;
  sourceId?: string;
}

function roundTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildManualFoodItem(input: ManualFoodItemInput): FoodItem {
  const cleanName = input.name.trim();
  const servingG = Math.max(1, roundTwoDecimals(input.defaultServingG));
  return {
    id: input.id ?? '',
    name: cleanName,
    normalized_name: normalizeFoodSearchQuery(cleanName) || 'manual food',
    source: input.source ?? 'manual',
    source_id: input.sourceId ?? input.barcode ?? 'manual',
    barcode: input.barcode ?? null,
    kcal_per_100g: Math.max(0, roundTwoDecimals(input.kcalPer100g)),
    protein_per_100g: Math.max(0, roundTwoDecimals(input.proteinPer100g)),
    carbs_per_100g: Math.max(0, roundTwoDecimals(input.carbsPer100g)),
    fat_per_100g: Math.max(0, roundTwoDecimals(input.fatPer100g)),
    default_serving_g: servingG,
    serving_label: input.servingLabel?.trim() || `${Math.round(servingG)} g`,
    is_outlier: input.kcalPer100g > 900,
  };
}

export const COACH_DISCLAIMER_TEXT =
  'For general wellness information only — not medical or clinical nutrition advice.';

function hasUnsafeLowCalorieText(text: string): boolean {
  const matches = text.matchAll(/\b(\d{3,4})\s*(?:kcal|calories?|cal)\b/gi);
  for (const m of matches) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 250 && val < MIN_DAILY_KCAL_GOAL) {
      return true;
    }
  }
  return false;
}

export interface FallbackCoachInput {
  dailyKcalGoal: number;
  avgEatenKcal: number;
  avgProteinG: number;
  workoutCount: number;
  avgBurnedKcal: number;
  daysLogged?: number;
}

export function buildFallbackCoachResponse(input: FallbackCoachInput): CoachResponse {
  const safeGoal = Math.max(MIN_DAILY_KCAL_GOAL, Math.round(input.dailyKcalGoal || 1800));
  const targetProtein = Math.round((safeGoal * DEFAULT_MACRO_SPLIT.proteinPct) / 4);
  const daysLogged = input.daysLogged ?? 0;
  const tips: CoachTip[] = [];

  if (daysLogged === 0 && input.avgEatenKcal === 0) {
    tips.push({
      title: 'Start with steady meal logs',
      action: `Log breakfast, lunch, and water around your ${safeGoal} kcal goal over the next 3 days to sharpen trend estimates.`,
      metricRef: 'logging_consistency',
    });
  } else if (input.avgEatenKcal > safeGoal + 200) {
    tips.push({
      title: 'Trim evening calorie surplus',
      action: `Your recent daily average (${Math.round(input.avgEatenKcal)} kcal) sits above your ${safeGoal} kcal target. Swap one calorie-dense snack for fruit or yogurt.`,
      metricRef: 'avg_eaten_kcal',
    });
  } else if (input.avgEatenKcal > 0 && input.avgEatenKcal < MIN_DAILY_KCAL_GOAL) {
    tips.push({
      title: 'Fuel enough daily energy',
      action: `Recent logged intake (${Math.round(input.avgEatenKcal)} kcal) is below ${MIN_DAILY_KCAL_GOAL} kcal. Aim closer to ${safeGoal} kcal for sustainable energy.`,
      metricRef: 'minimum_energy_safety',
    });
  } else {
    tips.push({
      title: 'Keep calorie pacing consistent',
      action: `Recent daily intake averages ${Math.round(input.avgEatenKcal)} kcal against your ${safeGoal} kcal goal. Keep spacing balanced meals.`,
      metricRef: 'avg_eaten_kcal',
    });
  }

  if (input.avgProteinG < Math.max(55, Math.round(targetProtein * 0.75))) {
    tips.push({
      title: 'Boost per-meal protein',
      action: `Average protein (${Math.round(input.avgProteinG)}g/day) trails your ~${targetProtein}g target. Add eggs, lentils, yogurt, or lean tofu to one meal.`,
      metricRef: 'avg_protein_g',
    });
  } else {
    tips.push({
      title: 'Maintain strong protein intake',
      action: `Protein averages ${Math.round(input.avgProteinG)}g/day. Keep pairing lean protein with fiber-rich vegetables.`,
      metricRef: 'avg_protein_g',
    });
  }

  if (input.workoutCount < 4) {
    tips.push({
      title: 'Add light movement sessions',
      action: `You logged ${input.workoutCount} workouts (${Math.round(input.avgBurnedKcal)} kcal/day). Adding two 25-minute walks helps steady net balance.`,
      metricRef: 'workout_frequency',
    });
  } else {
    tips.push({
      title: 'Balance workouts with hydration',
      action: `Great cadence with ${input.workoutCount} workouts. Pair higher-burn sessions with an extra 500 ml of water.`,
      metricRef: 'workout_frequency',
    });
  }

  return {
    tips: tips.slice(0, 3),
    disclaimer: COACH_DISCLAIMER_TEXT,
    source: 'fallback',
    cached: false,
    generatedAt: new Date().toISOString(),
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
  };
}

export function normalizeCoachResponse(
  raw: unknown,
  fallbackInput: FallbackCoachInput,
): CoachResponse {
  const fallback = buildFallbackCoachResponse(fallbackInput);
  if (typeof raw !== 'object' || raw === null) {
    return fallback;
  }

  const record = raw as Record<string, unknown>;
  const rawTips = Array.isArray(record['tips']) ? record['tips'] : [];
  const validTips: CoachTip[] = [];

  for (const item of rawTips) {
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as Record<string, unknown>;
    const title = typeof rec['title'] === 'string' ? rec['title'].trim() : '';
    const action = typeof rec['action'] === 'string' ? rec['action'].trim() : '';
    const metricRef = typeof rec['metricRef'] === 'string' ? rec['metricRef'].trim() : 'general';
    if (!title || !action) continue;
    if (hasUnsafeLowCalorieText(title) || hasUnsafeLowCalorieText(action)) continue;
    validTips.push({ title, action, metricRef });
    if (validTips.length === 3) break;
  }

  for (const fbTip of fallback.tips) {
    if (validTips.length >= 3) break;
    if (!validTips.some((t) => t.title === fbTip.title)) {
      validTips.push(fbTip);
    }
  }

  const usageRec =
    typeof record['usage'] === 'object' && record['usage'] !== null
      ? (record['usage'] as Record<string, unknown>)
      : {};

  return {
    tips: validTips.slice(0, 3),
    disclaimer: COACH_DISCLAIMER_TEXT,
    source: record['source'] === 'llm' && validTips.length === 3 ? 'llm' : 'fallback',
    cached: Boolean(record['cached']),
    rateLimited: Boolean(record['rateLimited']),
    generatedAt:
      typeof record['generatedAt'] === 'string' ? record['generatedAt'] : fallback.generatedAt,
    usage: {
      promptTokens: Number(usageRec['promptTokens'] ?? 0) || 0,
      completionTokens: Number(usageRec['completionTokens'] ?? 0) || 0,
      totalTokens: Number(usageRec['totalTokens'] ?? 0) || 0,
    },
  };
}

/**
 * Fits an OLS trend over logged weight points and falls back to net-calorie energy
 * balance (7700 kcal/kg) to estimate the date the user will reach goalWeightKg.
 */
export function predictGoalWeightDate(input: {
  currentWeightKg: number;
  goalWeightKg: number;
  dailyKcalGoal: number;
  series: readonly ProgressSeriesPoint[];
  referenceDateIso?: string;
}): WeightPredictionResult {
  const refIso = input.referenceDateIso ?? formatIsoDateLocal();
  const deltaToGoal = input.goalWeightKg - input.currentWeightKg;

  if (Math.abs(deltaToGoal) < 0.2) {
    return {
      estimatedDateIso: refIso,
      estimatedDaysRemaining: 0,
      weeklyChangeKg: 0,
      modelUsed: 'linear_regression',
      statusMessage: 'You are already at your goal weight.',
    };
  }

  const refTime = parseIsoDateUtc(refIso).getTime();
  const points = input.series
    .filter((pt): pt is ProgressSeriesPoint & { avgWeightKg: number } => pt.avgWeightKg !== null)
    .map((pt) => ({
      dayOffset: (parseIsoDateUtc(pt.bucketDate).getTime() - refTime) / MS_PER_DAY,
      weightKg: pt.avgWeightKg,
    }))
    .sort((a, b) => a.dayOffset - b.dayOffset);

  if (points.length >= 3) {
    const daySpan = (points[points.length - 1]?.dayOffset ?? 0) - (points[0]?.dayOffset ?? 0);
    if (daySpan >= 2) {
      const meanX = points.reduce((s, p) => s + p.dayOffset, 0) / points.length;
      const meanY = points.reduce((s, p) => s + p.weightKg, 0) / points.length;
      let num = 0;
      let den = 0;
      for (const p of points) {
        const dx = p.dayOffset - meanX;
        num += dx * (p.weightKg - meanY);
        den += dx * dx;
      }

      if (den > 0) {
        const slopeKgPerDay = num / den;
        // Require trend moving in the desired direction at a meaningful rate (>= 10 g/day).
        if (slopeKgPerDay * deltaToGoal > 0 && Math.abs(slopeKgPerDay) >= 0.01) {
          const rawDays = Math.ceil(deltaToGoal / slopeKgPerDay);
          if (rawDays > 0 && rawDays <= 1095) {
            return {
              estimatedDateIso: shiftIsoDate(refIso, rawDays),
              estimatedDaysRemaining: rawDays,
              weeklyChangeKg: roundTwoDecimals(slopeKgPerDay * 7),
              modelUsed: 'linear_regression',
              statusMessage: `Projected from recent weight trend (${roundTwoDecimals(slopeKgPerDay * 7)} kg/week).`,
            };
          }
        }
      }
    }
  }

  // Fallback: estimate net daily energy balance relative to daily calorie goal + burned calories
  const intakeDays = input.series.filter((pt) => pt.eatenKcal > 0);
  if (intakeDays.length >= 2) {
    const avgNetDeltaKcal =
      intakeDays.reduce((s, pt) => s + (pt.eatenKcal - input.dailyKcalGoal - pt.burnedKcal), 0) /
      intakeDays.length;
    const expectedKgPerDay = avgNetDeltaKcal / KCAL_PER_KG_BODY_WEIGHT;
    // Note: if eating below goal (negative net vs target maintenance), adjust gently if goal is weight loss
    if (expectedKgPerDay * deltaToGoal > 0 && Math.abs(expectedKgPerDay) >= 0.01) {
      const days = Math.ceil(deltaToGoal / expectedKgPerDay);
      if (days > 0 && days <= 1095) {
        return {
          estimatedDateIso: shiftIsoDate(refIso, days),
          estimatedDaysRemaining: days,
          weeklyChangeKg: roundTwoDecimals(expectedKgPerDay * 7),
          modelUsed: 'energy_balance_fallback',
          statusMessage: `Estimated from recent calorie balance (${roundTwoDecimals(expectedKgPerDay * 7)} kg/week).`,
        };
      }
    }
  }

  return {
    estimatedDateIso: null,
    estimatedDaysRemaining: null,
    weeklyChangeKg: null,
    modelUsed: 'insufficient_data',
    statusMessage: 'Log at least 3 weight entries across several days to project your goal date.',
  };
}

/**
 * Content-based recipe recommender scoring macro ratio cosine similarity + diet tag
 * Jaccard overlap + calorie budget fit for the user's remaining macros.
 */
export function recommendRecipesForRemaining(input: {
  recipes: readonly Recipe[];
  remainingKcal: number;
  macroTargets: MacroTargets;
  actualMacros: { carbsG: number; proteinG: number; fatG: number };
  preferredDietTags?: readonly string[];
  preferredMealTypes?: readonly string[];
  topK?: number;
}): RecommendedRecipeItem[] {
  const topK = input.topK ?? 5;
  const targetBudget = Math.max(150, input.remainingKcal);

  const remCarbsKcal = Math.max(20, (input.macroTargets.carbsG - input.actualMacros.carbsG) * 4);
  const remProteinKcal = Math.max(
    20,
    (input.macroTargets.proteinG - input.actualMacros.proteinG) * 4,
  );
  const remFatKcal = Math.max(18, (input.macroTargets.fatG - input.actualMacros.fatG) * 9);
  const remNorm = Math.hypot(remCarbsKcal, remProteinKcal, remFatKcal);

  const prefTags = new Set((input.preferredDietTags ?? []).map((t) => t.toLowerCase()));
  const prefMeals = new Set((input.preferredMealTypes ?? []).map((m) => m.toLowerCase()));

  const scored: RecommendedRecipeItem[] = input.recipes.map((recipe) => {
    const rC = Math.max(0, recipe.carbs_per_serving * 4);
    const rP = Math.max(0, recipe.protein_per_serving * 4);
    const rF = Math.max(0, recipe.fat_per_serving * 9);
    const rNorm = Math.hypot(rC, rP, rF);

    const cosineSim =
      remNorm > 0 && rNorm > 0
        ? (remCarbsKcal * rC + remProteinKcal * rP + remFatKcal * rF) / (remNorm * rNorm)
        : 0;

    // Penalize recipes that overshoot remaining calorie budget heavily while rewarding good meal fit
    const desiredKcal = Math.min(targetBudget, 650);
    const kcalDiffRatio =
      Math.abs(recipe.kcal_per_serving - desiredKcal) / Math.max(desiredKcal, 250);
    const overshootPenalty = recipe.kcal_per_serving > targetBudget ? 0.72 : 1;
    const calorieFit = Math.exp(-kcalDiffRatio) * overshootPenalty;

    const macroFitScore = roundTwoDecimals((0.65 * cosineSim + 0.35 * calorieFit) * 100) / 100;

    let dietTagScore = 0.5;
    if (prefTags.size > 0) {
      const rTags = new Set(recipe.diet_tags.map((t) => t.toLowerCase()));
      let intersection = 0;
      for (const t of prefTags) {
        if (rTags.has(t)) intersection += 1;
      }
      const union = new Set([...prefTags, ...rTags]).size;
      dietTagScore = union > 0 ? intersection / union : 0;
    }

    let mealBoost = 0;
    if (prefMeals.size > 0 && recipe.meal_types.some((m) => prefMeals.has(m.toLowerCase()))) {
      mealBoost = 0.08;
    }

    const combined =
      prefTags.size > 0
        ? 0.72 * macroFitScore + 0.28 * dietTagScore + mealBoost
        : 0.9 * macroFitScore + 0.1 * dietTagScore + mealBoost;

    const score = roundTwoDecimals(Math.min(1, combined));
    const fitReason = `${Math.round(recipe.kcal_per_serving)} kcal · ${Math.round(recipe.protein_per_serving)}g protein fits ${Math.round(input.remainingKcal)} kcal left`;

    return {
      recipe,
      score,
      macroFitScore: roundTwoDecimals(macroFitScore),
      dietTagScore: roundTwoDecimals(dietTagScore),
      fitReason,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}
