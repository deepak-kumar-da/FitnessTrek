export type Gender = 'male' | 'female' | 'other';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

export type Units = 'metric' | 'imperial';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export interface Profile {
  id: string;
  gender: Gender;
  height_cm: number;
  birth_year: number;
  start_weight_kg: number;
  goal_weight_kg: number;
  target_date: string; // YYYY-MM-DD
  activity_level: ActivityLevel;
  units: Units;
  daily_kcal_goal: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ProfileUpsertInput {
  id: string;
  gender: Gender;
  height_cm: number;
  birth_year: number;
  start_weight_kg: number;
  goal_weight_kg: number;
  target_date: string;
  activity_level: ActivityLevel;
  units: Units;
  daily_kcal_goal: number;
}

export interface FoodItem {
  id: string;
  name: string;
  normalized_name: string;
  source: string;
  source_id: string;
  barcode: string | null;
  kcal_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  default_serving_g: number;
  serving_label: string;
  is_outlier: boolean;
}

export interface FoodLog {
  id: string;
  user_id: string;
  food_id: string | null;
  recipe_id: string | null;
  logged_at: string; // YYYY-MM-DD
  meal_type: MealType;
  quantity: number;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  serving: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface FoodLogCreateInput {
  id: string;
  user_id: string;
  food_id: string | null;
  recipe_id?: string | null;
  logged_at: string;
  meal_type: MealType;
  quantity: number;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  serving: string;
}

export interface WaterLog {
  id: string;
  user_id: string;
  logged_at: string;
  amount_ml: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface WeightLog {
  id: string;
  user_id: string;
  logged_at: string;
  weight_kg: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface WorkoutCatalogItem {
  id: string;
  name: string;
  category: string;
  met: number;
  is_popular: boolean;
  created_at: string;
  updated_at: string;
}

export interface CustomWorkout {
  id: string;
  user_id: string;
  name: string;
  category: string;
  met: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CustomWorkoutCreateInput {
  id: string;
  user_id: string;
  name: string;
  category: string;
  met: number;
}

export interface WorkoutLog {
  id: string;
  user_id: string;
  workout_catalog_id: string | null;
  name: string;
  category: string;
  met: number;
  duration_minutes: number;
  burned_kcal: number;
  steps: number | null;
  logged_at: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface WorkoutLogCreateInput {
  id: string;
  user_id: string;
  workout_catalog_id: string | null;
  name: string;
  category: string;
  met: number;
  duration_minutes: number;
  burned_kcal: number;
  steps?: number | null;
  logged_at: string;
}

export interface DailyWorkoutSummary {
  totalBurnedKcal: number;
  totalDurationMinutes: number;
  totalSteps: number;
  workoutCount: number;
}

export interface MacroSplitRatio {
  carbsPct: number;
  proteinPct: number;
  fatPct: number;
}

export interface MacroTargets {
  carbsG: number;
  proteinG: number;
  fatG: number;
  carbsKcal: number;
  proteinKcal: number;
  fatKcal: number;
}

export interface CalorieGoalResult {
  bmr: number;
  tdee: number;
  daysRemaining: number;
  uncappedGoalKcal: number;
  dailyKcalGoal: number;
  clampedToMinimum: boolean;
  belowBmrWarning: boolean;
  macros: MacroTargets;
}

export interface DailyTrackerSummary {
  goalKcal: number;
  eatenKcal: number;
  burnedKcal: number;
  remainingKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  macroTargets: MacroTargets;
  waterMl: number;
  mealCalories: Record<MealType, number>;
  mealBudgets: Record<MealType, number>;
}

export interface WeekDayItem {
  iso: string;
  weekdayLabel: string;
  dayNumber: number;
  isToday: boolean;
  isSelected: boolean;
}
