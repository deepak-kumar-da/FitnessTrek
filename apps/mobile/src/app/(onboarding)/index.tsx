import {
  ACTIVITY_LABELS,
  AppError,
  calculateDailyCalorieGoal,
  cmToIn,
  inToCm,
  kgToLb,
  lbToKg,
  logger,
  validateProfileForm,
  type ActivityLevel,
  type Gender,
  type Units,
} from '@fitnesstrek/shared';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProfileBudgetPreview } from '@/components/ProfileBudgetPreview';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { recordInitialWeightLog, upsertProfile } from '@/lib/profileService';
import { useAuth } from '@/providers/AuthProvider';

const GENDERS: readonly { value: Gender; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

const ACTIVITY_LEVELS: readonly ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
];

function getDefaultTargetDate(daysFromNow: number): string {
  const date = new Date(Date.now() + daysFromNow * 86_400_000);
  return date.toISOString().slice(0, 10);
}

export default function OnboardingWizardScreen() {
  const { user, setProfile, signOut } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [units, setUnits] = useState<Units>('metric');
  const [gender, setGender] = useState<Gender>('male');
  const [birthYearText, setBirthYearText] = useState('1998');
  const [heightText, setHeightText] = useState('172');
  const [currentWeightText, setCurrentWeightText] = useState('74');
  const [goalWeightText, setGoalWeightText] = useState('68');
  const [targetDate, setTargetDate] = useState(() => getDefaultTargetDate(90));
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canonicalValues = useMemo(() => {
    const heightRaw = Number(heightText);
    const currentRaw = Number(currentWeightText);
    const goalRaw = Number(goalWeightText);

    return {
      gender,
      birthYear: Number.parseInt(birthYearText, 10),
      heightCm: units === 'metric' ? heightRaw : inToCm(heightRaw),
      currentWeightKg: units === 'metric' ? currentRaw : lbToKg(currentRaw),
      goalWeightKg: units === 'metric' ? goalRaw : lbToKg(goalRaw),
      targetDate: targetDate.trim(),
      activityLevel,
      units,
    };
  }, [
    activityLevel,
    birthYearText,
    currentWeightText,
    gender,
    goalWeightText,
    heightText,
    targetDate,
    units,
  ]);

  const handleToggleUnits = (nextUnits: Units): void => {
    if (nextUnits === units) {
      return;
    }
    const h = Number(heightText);
    const cw = Number(currentWeightText);
    const gw = Number(goalWeightText);

    if (Number.isFinite(h) && h > 0) {
      setHeightText(nextUnits === 'imperial' ? cmToIn(h).toFixed(1) : inToCm(h).toFixed(1));
    }
    if (Number.isFinite(cw) && cw > 0) {
      setCurrentWeightText(
        nextUnits === 'imperial' ? kgToLb(cw).toFixed(1) : lbToKg(cw).toFixed(1),
      );
    }
    if (Number.isFinite(gw) && gw > 0) {
      setGoalWeightText(nextUnits === 'imperial' ? kgToLb(gw).toFixed(1) : lbToKg(gw).toFixed(1));
    }
    setUnits(nextUnits);
  };

  const handleNextStep = (): void => {
    setErrorMessage(null);
    if (step === 1) {
      const currentYear = new Date().getUTCFullYear();
      if (
        !Number.isInteger(canonicalValues.birthYear) ||
        canonicalValues.birthYear < 1900 ||
        canonicalValues.birthYear > currentYear - 10
      ) {
        setErrorMessage(`Enter a valid birth year between 1900 and ${currentYear - 10}.`);
        return;
      }
      if (
        !Number.isFinite(canonicalValues.heightCm) ||
        canonicalValues.heightCm <= 50 ||
        canonicalValues.heightCm >= 300
      ) {
        setErrorMessage('Enter a valid height (51–299 cm or 20–117 in).');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      const validation = validateProfileForm(canonicalValues);
      if (!validation.valid) {
        const firstError = Object.values(validation.errors)[0];
        setErrorMessage(firstError ?? 'Please review your inputs.');
        return;
      }
      setStep(3);
    }
  };

  const handleCompleteOnboarding = async (): Promise<void> => {
    if (!user) {
      setErrorMessage('Session expired. Please sign in again.');
      return;
    }

    const validation = validateProfileForm(canonicalValues);
    if (!validation.valid) {
      const firstError = Object.values(validation.errors)[0];
      setErrorMessage(firstError ?? 'Please fix invalid fields.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const goal = calculateDailyCalorieGoal({
        gender: canonicalValues.gender,
        weightKg: canonicalValues.currentWeightKg,
        goalWeightKg: canonicalValues.goalWeightKg,
        heightCm: canonicalValues.heightCm,
        birthYear: canonicalValues.birthYear,
        targetDate: canonicalValues.targetDate,
        activityLevel: canonicalValues.activityLevel,
      });

      const savedProfile = await upsertProfile({
        id: user.id,
        gender: canonicalValues.gender,
        height_cm: Number(canonicalValues.heightCm.toFixed(2)),
        birth_year: canonicalValues.birthYear,
        start_weight_kg: Number(canonicalValues.currentWeightKg.toFixed(2)),
        goal_weight_kg: Number(canonicalValues.goalWeightKg.toFixed(2)),
        target_date: canonicalValues.targetDate,
        activity_level: canonicalValues.activityLevel,
        units: canonicalValues.units,
        daily_kcal_goal: goal.dailyKcalGoal,
      });

      const todayIso = new Date().toISOString().slice(0, 10);
      try {
        await recordInitialWeightLog(
          user.id,
          Number(canonicalValues.currentWeightKg.toFixed(2)),
          todayIso,
        );
      } catch (weightErr) {
        logger.warn('Profile created, but initial weight_logs insert failed', {
          error: weightErr instanceof Error ? weightErr.message : String(weightErr),
        });
      }

      setProfile(savedProfile);
    } catch (error) {
      setErrorMessage(
        error instanceof AppError
          ? error.userMessage
          : 'Could not save your profile. Please retry.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topBar}>
            <View>
              <ThemedText type="small" style={styles.stepLabel}>
                Step {step} of 3
              </ThemedText>
              <ThemedText type="title">Set up your plan</ThemedText>
            </View>
            <Pressable onPress={() => void signOut()} accessibilityRole="button">
              <Text style={styles.signOutLink}>Sign out</Text>
            </Pressable>
          </View>

          {step === 1 && (
            <ThemedView type="backgroundElement" style={styles.card}>
              <ThemedText type="subtitle">About you</ThemedText>

              <View style={styles.fieldGroup}>
                <ThemedText type="small">Preferred Units</ThemedText>
                <View style={styles.chipRow}>
                  {(['metric', 'imperial'] as const).map((option) => (
                    <Pressable
                      key={option}
                      onPress={() => handleToggleUnits(option)}
                      style={[styles.chip, units === option && styles.chipActive]}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.chipText, units === option && styles.chipTextActive]}>
                        {option === 'metric' ? 'Metric (kg / cm)' : 'Imperial (lb / in)'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <ThemedText type="small">Gender</ThemedText>
                <View style={styles.chipRow}>
                  {GENDERS.map((item) => (
                    <Pressable
                      key={item.value}
                      onPress={() => setGender(item.value)}
                      style={[styles.chip, gender === item.value && styles.chipActive]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[styles.chipText, gender === item.value && styles.chipTextActive]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <ThemedText type="small">Birth Year</ThemedText>
                <TextInput
                  value={birthYearText}
                  onChangeText={setBirthYearText}
                  keyboardType="number-pad"
                  placeholder="1998"
                  placeholderTextColor="#64748B"
                  style={styles.input}
                  accessibilityLabel="Birth year"
                />
              </View>

              <View style={styles.fieldGroup}>
                <ThemedText type="small">
                  Height ({units === 'metric' ? 'cm' : 'inches'})
                </ThemedText>
                <TextInput
                  value={heightText}
                  onChangeText={setHeightText}
                  keyboardType="decimal-pad"
                  placeholder={units === 'metric' ? '172' : '67.7'}
                  placeholderTextColor="#64748B"
                  style={styles.input}
                  accessibilityLabel="Height"
                />
              </View>
            </ThemedView>
          )}

          {step === 2 && (
            <ThemedView type="backgroundElement" style={styles.card}>
              <ThemedText type="subtitle">Weight &amp; Activity</ThemedText>

              <View style={styles.fieldGroup}>
                <ThemedText type="small">
                  Current Weight ({units === 'metric' ? 'kg' : 'lb'})
                </ThemedText>
                <TextInput
                  value={currentWeightText}
                  onChangeText={setCurrentWeightText}
                  keyboardType="decimal-pad"
                  style={styles.input}
                  accessibilityLabel="Current weight"
                />
              </View>

              <View style={styles.fieldGroup}>
                <ThemedText type="small">
                  Goal Weight ({units === 'metric' ? 'kg' : 'lb'})
                </ThemedText>
                <TextInput
                  value={goalWeightText}
                  onChangeText={setGoalWeightText}
                  keyboardType="decimal-pad"
                  style={styles.input}
                  accessibilityLabel="Goal weight"
                />
              </View>

              <View style={styles.fieldGroup}>
                <ThemedText type="small">Target Date (YYYY-MM-DD)</ThemedText>
                <TextInput
                  value={targetDate}
                  onChangeText={setTargetDate}
                  placeholder="2027-03-01"
                  placeholderTextColor="#64748B"
                  style={styles.input}
                  accessibilityLabel="Target date"
                />
                <View style={styles.chipRow}>
                  {[30, 90, 180].map((days) => (
                    <Pressable
                      key={days}
                      onPress={() => setTargetDate(getDefaultTargetDate(days))}
                      style={styles.presetChip}
                      accessibilityRole="button"
                    >
                      <Text style={styles.presetChipText}>+{days} days</Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <ThemedText type="small">Activity Level</ThemedText>
                <View style={styles.activityList}>
                  {ACTIVITY_LEVELS.map((level) => (
                    <Pressable
                      key={level}
                      onPress={() => setActivityLevel(level)}
                      style={[styles.activityItem, activityLevel === level && styles.chipActive]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[styles.chipText, activityLevel === level && styles.chipTextActive]}
                      >
                        {ACTIVITY_LABELS[level]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </ThemedView>
          )}

          {step === 3 && (
            <View style={styles.stepThreeGroup}>
              <ProfileBudgetPreview
                gender={canonicalValues.gender}
                weightKg={canonicalValues.currentWeightKg}
                goalWeightKg={canonicalValues.goalWeightKg}
                heightCm={canonicalValues.heightCm}
                birthYear={canonicalValues.birthYear}
                targetDate={canonicalValues.targetDate}
                activityLevel={canonicalValues.activityLevel}
              />
            </View>
          )}

          {errorMessage && (
            <View style={styles.errorBox} accessibilityRole="alert">
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          <View style={styles.navRow}>
            {step > 1 && (
              <Pressable
                onPress={() => {
                  setErrorMessage(null);
                  setStep((prev) => (prev === 3 ? 2 : 1));
                }}
                style={styles.secondaryButton}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Back</Text>
              </Pressable>
            )}

            {step < 3 ? (
              <Pressable
                onPress={handleNextStep}
                style={[styles.primaryButton, styles.flex]}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>Continue</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void handleCompleteOnboarding()}
                disabled={submitting}
                style={[styles.primaryButton, styles.flex, submitting && styles.buttonDisabled]}
                accessibilityRole="button"
                accessibilityLabel="Finish onboarding"
              >
                {submitting ? (
                  <ActivityIndicator color="#052E16" />
                ) : (
                  <Text style={styles.primaryButtonText}>Save &amp; Start Tracking</Text>
                )}
              </Pressable>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: {
    padding: 20,
    gap: 16,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepLabel: {
    color: '#10B981',
    fontWeight: '700',
  },
  signOutLink: {
    color: '#94A3B8',
    fontWeight: '600',
  },
  card: {
    borderRadius: 16,
    padding: 18,
    gap: 14,
  },
  stepThreeGroup: {
    gap: 12,
  },
  fieldGroup: {
    gap: 6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
  },
  chipActive: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  chipText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#052E16',
  },
  presetChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  presetChipText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  activityList: {
    gap: 8,
  },
  activityItem: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
  },
  input: {
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  navRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryButton: {
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#052E16',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: '#475569',
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
  },
});
