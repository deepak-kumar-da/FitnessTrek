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
