import {
  ACTIVITY_LABELS,
  AppError,
  calculateDailyCalorieGoal,
  cmToIn,
  inToCm,
  kgToLb,
  lbToKg,
  validateProfileForm,
  type ActivityLevel,
  type Gender,
  type Units,
} from '@fitnesstrek/shared';
import { useRouter } from 'expo-router';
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
import { DataAndAccountCard } from '@/components/settings/DataAndAccountCard';
import { RemindersCard } from '@/components/settings/RemindersCard';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { upsertProfile } from '@/lib/profileService';
import { triggerMobileTestError } from '@/lib/sentry';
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

export default function SettingsScreen() {
  const router = useRouter();
  const { user, profile, setProfile, signOut } = useAuth();

  const [units, setUnits] = useState<Units>(profile?.units ?? 'metric');
  const [gender, setGender] = useState<Gender>(profile?.gender ?? 'male');
  const [birthYearText, setBirthYearText] = useState(String(profile?.birth_year ?? 1998));
  const [heightText, setHeightText] = useState(() => {
    const cm = profile?.height_cm ?? 172;
    return profile?.units === 'imperial' ? cmToIn(cm).toFixed(1) : String(cm);
  });
  const [weightText, setWeightText] = useState(() => {
    const kg = profile?.start_weight_kg ?? 74;
    return profile?.units === 'imperial' ? kgToLb(kg).toFixed(1) : String(kg);
  });
  const [goalWeightText, setGoalWeightText] = useState(() => {
    const kg = profile?.goal_weight_kg ?? 68;
    return profile?.units === 'imperial' ? kgToLb(kg).toFixed(1) : String(kg);
  });
  const [targetDate, setTargetDate] = useState(profile?.target_date ?? '2027-03-01');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    profile?.activity_level ?? 'moderate',
  );

  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canonicalValues = useMemo(() => {
    const heightRaw = Number(heightText);
    const weightRaw = Number(weightText);
    const goalRaw = Number(goalWeightText);

    return {
      gender,
      birthYear: Number.parseInt(birthYearText, 10),
      heightCm: units === 'metric' ? heightRaw : inToCm(heightRaw),
      currentWeightKg: units === 'metric' ? weightRaw : lbToKg(weightRaw),
      goalWeightKg: units === 'metric' ? goalRaw : lbToKg(goalRaw),
      targetDate: targetDate.trim(),
      activityLevel,
      units,
    };
  }, [
    activityLevel,
    birthYearText,
    gender,
    goalWeightText,
    heightText,
    targetDate,
    units,
    weightText,
  ]);

  const handleToggleUnits = (nextUnits: Units): void => {
    if (nextUnits === units) {
      return;
    }
    const h = Number(heightText);
    const w = Number(weightText);
    const gw = Number(goalWeightText);

    if (Number.isFinite(h) && h > 0) {
      setHeightText(nextUnits === 'imperial' ? cmToIn(h).toFixed(1) : inToCm(h).toFixed(1));
    }
    if (Number.isFinite(w) && w > 0) {
      setWeightText(nextUnits === 'imperial' ? kgToLb(w).toFixed(1) : lbToKg(w).toFixed(1));
    }
    if (Number.isFinite(gw) && gw > 0) {
      setGoalWeightText(nextUnits === 'imperial' ? kgToLb(gw).toFixed(1) : lbToKg(gw).toFixed(1));
    }
    setUnits(nextUnits);
    setStatusMessage(null);
  };

  const handleSaveProfile = async (): Promise<void> => {
    if (!user) {
      setErrorMessage('You must be signed in to update your profile.');
      return;
    }

    const validation = validateProfileForm(canonicalValues);
    if (!validation.valid) {
      const firstError = Object.values(validation.errors)[0];
      setErrorMessage(firstError ?? 'Please fix invalid fields.');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);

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

      const updated = await upsertProfile({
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

      setProfile(updated);
      setStatusMessage(`Profile updated. Daily goal: ${updated.daily_kcal_goal} kcal/day.`);
    } catch (error) {
      setErrorMessage(
        error instanceof AppError ? error.userMessage : 'Could not save settings. Please retry.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async (): Promise<void> => {
    setSigningOut(true);
    setErrorMessage(null);
    try {
      await signOut();
    } catch (error) {
      setErrorMessage(
        error instanceof AppError ? error.userMessage : 'Sign out failed. Please retry.',
      );
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topRow}>
            <ThemedText type="title">Settings</ThemedText>
            <Pressable onPress={() => router.back()} accessibilityRole="button">
              <Text style={styles.backLink}>Done</Text>
            </Pressable>
          </View>

          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="subtitle">Account</ThemedText>
            <ThemedText type="small" style={styles.subtle}>
              Signed in as {user?.email ?? '—'}
            </ThemedText>
            <Pressable
              onPress={() => void handleSignOut()}
              disabled={signingOut}
              style={styles.signOutButton}
              accessibilityRole="button"
              accessibilityLabel="Sign out"
            >
              <Text style={styles.signOutText}>{signingOut ? 'Signing out...' : 'Sign Out'}</Text>
            </Pressable>
          </ThemedView>

          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="subtitle">Profile &amp; Units</ThemedText>

            <View style={styles.fieldGroup}>
              <ThemedText type="small">Units</ThemedText>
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
                    <Text style={[styles.chipText, gender === item.value && styles.chipTextActive]}>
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
                style={styles.input}
                accessibilityLabel="Birth year"
              />
            </View>

            <View style={styles.fieldGroup}>
              <ThemedText type="small">Height ({units === 'metric' ? 'cm' : 'inches'})</ThemedText>
              <TextInput
                value={heightText}
                onChangeText={setHeightText}
                keyboardType="decimal-pad"
                style={styles.input}
                accessibilityLabel="Height"
              />
            </View>

            <View style={styles.fieldGroup}>
              <ThemedText type="small">
                Start / Current Weight ({units === 'metric' ? 'kg' : 'lb'})
              </ThemedText>
              <TextInput
                value={weightText}
                onChangeText={setWeightText}
                keyboardType="decimal-pad"
                style={styles.input}
                accessibilityLabel="Current weight"
              />
            </View>

            <View style={styles.fieldGroup}>
              <ThemedText type="small">Goal Weight ({units === 'metric' ? 'kg' : 'lb'})</ThemedText>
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
                style={styles.input}
                accessibilityLabel="Target date"
              />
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

          <ProfileBudgetPreview
            gender={canonicalValues.gender}
            weightKg={canonicalValues.currentWeightKg}
            goalWeightKg={canonicalValues.goalWeightKg}
            heightCm={canonicalValues.heightCm}
            birthYear={canonicalValues.birthYear}
            targetDate={canonicalValues.targetDate}
            activityLevel={canonicalValues.activityLevel}
          />

          {errorMessage && (
            <View style={styles.errorBox} accessibilityRole="alert">
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          {statusMessage && (
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>{statusMessage}</Text>
            </View>
          )}

          <Pressable
            onPress={() => void handleSaveProfile()}
            disabled={saving}
            style={[styles.primaryButton, saving && styles.buttonDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Save profile changes"
          >
            {saving ? (
              <ActivityIndicator color="#052E16" />
            ) : (
              <Text style={styles.primaryButtonText}>Save Changes</Text>
            )}
          </Pressable>

          <RemindersCard />

          <DataAndAccountCard
            userId={user?.id ?? ''}
            profile={profile}
            onAccountDeleted={handleSignOut}
            onProfileUpdated={setProfile}
          />

          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="subtitle">Diagnostics</ThemedText>
            <Pressable
              onPress={triggerMobileTestError}
              style={styles.crashButton}
              accessibilityRole="button"
            >
              <Text style={styles.crashButtonText}>Trigger Test Error (Sentry)</Text>
            </Pressable>
          </ThemedView>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  safeArea: { flex: 1 },
  scrollContent: { padding: 20, gap: 16, maxWidth: 520, width: '100%', alignSelf: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  backLink: { color: '#10B981', fontWeight: '700', fontSize: 15 },
  subtle: { opacity: 0.75 },
  card: { borderRadius: 16, padding: 18, gap: 12 },
  fieldGroup: { gap: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
  },
  chipActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  chipText: { color: '#CBD5E1', fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: '#052E16' },
  activityList: { gap: 8 },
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
  primaryButton: {
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: { color: '#052E16', fontSize: 15, fontWeight: '700' },
  signOutButton: {
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  signOutText: { color: '#FCA5A5', fontWeight: '700', fontSize: 14 },
  crashButton: {
    backgroundColor: '#EF4444',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  crashButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  buttonDisabled: { opacity: 0.7 },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    padding: 10,
  },
  errorText: { color: '#FCA5A5', fontSize: 13 },
  infoBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 10,
    padding: 10,
  },
  infoText: { color: '#6EE7B7', fontSize: 13 },
});
