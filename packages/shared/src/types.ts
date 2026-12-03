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
  scan_training_consent?: boolean;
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
  scan_training_consent?: boolean;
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

export type RecipeEnergyRange = 'all' | 'under_300' | '300_600' | 'over_600';

export type RecipeSectionFilter = 'all' | 'high_protein' | 'new_this_week' | 'favorites';

export interface Recipe {
  id: string;
  name: string;
  normalized_name: string;
  source: string;
  source_id: string;
  minutes: number | null;
  servings: number;
  steps: string[];
  kcal_per_serving: number;
  protein_per_serving: number;
  carbs_per_serving: number;
  fat_per_serving: number;
  diet_tags: string[];
  allergens: string[];
  meal_types: string[];
  thumb_path: string | null;
  full_path: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecipeIngredient {
  id: string;
  recipe_id: string;
  food_id: string | null;
  name: string;
  quantity: number | null;
  unit: string | null;
  grams: number | null;
  sort_order: number;
}

export interface ScaledRecipeIngredient extends RecipeIngredient {
  scaledQuantity: number | null;
  scaledGrams: number | null;
  displayText: string;
}

export interface RecipeWithIngredients extends Recipe {
  ingredients: RecipeIngredient[];
}

export interface Favorite {
  id: string;
  user_id: string;
  recipe_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface RecipeFilterOptions {
  query?: string;
  dietTag?: string | null;
  mealType?: string | null;
  energyRange?: RecipeEnergyRange;
  section?: RecipeSectionFilter;
}

export type ProgressGranularity = 'daily' | 'weekly' | 'monthly';

export type BmiCategory = 'Underweight' | 'Normal' | 'Overweight' | 'Obese';

export interface ProgressSeriesPoint {
  bucketDate: string;
  label: string;
  avgWeightKg: number | null;
  eatenKcal: number;
  carbsKcal: number;
  proteinKcal: number;
  fatKcal: number;
  burnedKcal: number;
  steps: number;
  waterMl: number;
}

export interface ProgressOverview {
  latestWeightKg: number;
  currentStreakDays: number;
  longestStreakDays: number;
  totalLoggedDays: number;
  bmi: number;
  bmiCategory: BmiCategory;
}

export type ReminderKind = 'meals' | 'water' | 'weight';

export interface ReminderScheduleItem {
  kind: ReminderKind;
  enabled: boolean;
  hour: number;
  minute: number;
  title: string;
  body: string;
}

export interface UserExportPayload {
  profile: Profile | null;
  foodLogs: FoodLog[];
  workoutLogs: WorkoutLog[];
  waterLogs: WaterLog[];
  weightLogs: WeightLog[];
}

export type ScanMode = 'food' | 'barcode' | 'label';

export interface ScanLog {
  id: string;
  user_id: string;
  image_path: string;
  predicted_label: string | null;
  confirmed_label: string;
  confidence: number | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ScanLogCreateInput {
  id?: string;
  user_id: string;
  image_path: string;
  predicted_label: string | null;
  confirmed_label: string;
  confidence?: number | null;
}

export interface BarcodeLookupResult {
  found: boolean;
  source: 'catalog' | 'openfoodfacts' | 'local_cache';
  cached: boolean;
  barcode: string;
  food: FoodItem | null;
}

export interface FoodPrediction {
  label: string;
  confidence: number;
  foods: FoodItem[];
}

export interface FoodRecognitionResult {
  mode: 'food';
  predictions: FoodPrediction[];
}

export interface LabelOcrExtracted {
  name?: string;
  kcal_per_100g?: number;
  protein_per_100g?: number;
  carbs_per_100g?: number;
  fat_per_100g?: number;
  default_serving_g?: number;
  serving_label?: string;
  rawText?: string;
}

export interface CoachTip {
  title: string;
  action: string;
  metricRef: string;
}

export interface CoachUsageStats {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface CoachResponse {
  tips: CoachTip[];
  disclaimer: string;
  source: 'llm' | 'fallback';
  cached: boolean;
  rateLimited?: boolean;
  generatedAt: string;
  usage: CoachUsageStats;
}

export interface WeightPredictionResult {
  estimatedDateIso: string | null;
  estimatedDaysRemaining: number | null;
  weeklyChangeKg: number | null;
  modelUsed: 'linear_regression' | 'energy_balance_fallback' | 'insufficient_data';
  statusMessage: string;
}

export interface RecommendedRecipeItem {
  recipe: Recipe;
  score: number;
  macroFitScore: number;
  dietTagScore: number;
  fitReason: string;
}
