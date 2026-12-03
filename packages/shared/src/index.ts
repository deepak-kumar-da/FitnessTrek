export const APP_NAME = 'FitnessTrek';

export { AppError, type AppErrorCode, type AppErrorOptions } from './errors';
export {
  configureLogger,
  createLogger,
  getLoggerConfig,
  logger,
  type LogContext,
  type Logger,
  type LoggerConfig,
  type LogLevel,
  type SentryReporter,
} from './logger';
export {
  ACTIVITY_LABELS,
  ACTIVITY_MULTIPLIERS,
  DEFAULT_MACRO_SPLIT,
  KCAL_PER_KG_BODY_WEIGHT,
  MIN_DAILY_KCAL_GOAL,
  calculateBmr,
  calculateDailyCalorieGoal,
  calculateMacroSplit,
  calculateTdee,
  cmToIn,
  flOzToMl,
  inToCm,
  kgToLb,
  lbToKg,
  mlToFlOz,
  type BmrInput,
  type DailyCalorieGoalInput,
} from './calorieMath';
export {
  isActivityLevel,
  isGender,
  isUnits,
  validateEmail,
  validatePassword,
  validateProfileForm,
  type ProfileFormValues,
  type ValidationResult,
} from './validators';
export type {
  ActivityLevel,
  CalorieGoalResult,
  Gender,
  MacroSplitRatio,
  MacroTargets,
  MealType,
  Profile,
  ProfileUpsertInput,
  Units,
} from './types';
