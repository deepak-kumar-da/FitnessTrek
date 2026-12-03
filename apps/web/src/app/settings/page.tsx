'use client';

import {
  ACTIVITY_LABELS,
  calculateDailyCalorieGoal,
  validateProfileForm,
  type ActivityLevel,
  type Gender,
  type Profile,
  type Units,
} from '@fitnesstrek/shared';
import Link from 'next/link';
import React, { useState } from 'react';
import { AuthGuardNotice } from '@/components/AuthGuardNotice';
import { CrashTestButton } from '@/components/CrashTestButton';
import { useWebAuth } from '@/components/WebAuthProvider';
import { updateWebScanConsent, upsertWebProfile } from '@/lib/webService';

const ACTIVITY_LEVELS: readonly ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
];

function ProfileSettingsForm({
  userId,
  userEmail,
  profile,
  setProfile,
}: {
  userId: string;
  userEmail: string;
  profile: Profile | null;
  setProfile: (profile: Profile | null) => void;
}) {
  const [gender, setGender] = useState<Gender>(profile?.gender ?? 'male');
  const [birthYear, setBirthYear] = useState(String(profile?.birth_year ?? 1996));
  const [heightCm, setHeightCm] = useState(String(profile?.height_cm ?? 175));
  const [currentWeightKg, setCurrentWeightKg] = useState(String(profile?.start_weight_kg ?? 75));
  const [goalWeightKg, setGoalWeightKg] = useState(String(profile?.goal_weight_kg ?? 70));
  const [targetDate, setTargetDate] = useState(profile?.target_date ?? '2027-06-01');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    profile?.activity_level ?? 'moderate',
  );
  const [units, setUnits] = useState<Units>(profile?.units ?? 'metric');
  const [scanConsent, setScanConsent] = useState(Boolean(profile?.scan_training_consent));

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const parsed = {
      gender,
      birthYear: Number.parseInt(birthYear, 10),
      heightCm: Number(heightCm),
      currentWeightKg: Number(currentWeightKg),
      goalWeightKg: Number(goalWeightKg),
      targetDate: targetDate.trim(),
      activityLevel,
      units,
    };

    const validation = validateProfileForm(parsed);
    if (!validation.valid) {
      setErrorMsg(Object.values(validation.errors)[0] ?? 'Check profile inputs.');
      return;
    }

    const goal = calculateDailyCalorieGoal({
      gender: parsed.gender,
      weightKg: parsed.currentWeightKg,
      goalWeightKg: parsed.goalWeightKg,
      heightCm: parsed.heightCm,
      birthYear: parsed.birthYear,
      targetDate: parsed.targetDate,
      activityLevel: parsed.activityLevel,
    });

    setSaving(true);
    try {
      const updated = await upsertWebProfile({
        id: userId,
        gender,
        birth_year: parsed.birthYear,
        height_cm: parsed.heightCm,
        start_weight_kg: parsed.currentWeightKg,
        goal_weight_kg: parsed.goalWeightKg,
        target_date: parsed.targetDate,
        activity_level: activityLevel,
        units,
        daily_kcal_goal: goal.dailyKcalGoal,
        scan_training_consent: scanConsent,
      });
      setProfile(updated);
      setStatusMsg(`Saved! Daily calorie goal: ${updated.daily_kcal_goal} kcal.`);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleConsent = async (checked: boolean): Promise<void> => {
    setScanConsent(checked);
    if (!profile) return;
    try {
      const saved = await updateWebScanConsent(userId, checked);
      setProfile({ ...profile, scan_training_consent: saved });
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not update consent.');
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-50">Profile &amp; Settings</h1>
          <p className="text-sm text-slate-400">Signed in as {userEmail}</p>
        </div>
        <Link
          href="/export"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20"
        >
          Export Data (CSV)
        </Link>
      </div>

      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="settings-gender" className="block text-xs font-semibold text-slate-300">
              Gender
            </label>
            <select
              id="settings-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label htmlFor="settings-units" className="block text-xs font-semibold text-slate-300">
              Units
            </label>
            <select
              id="settings-units"
              value={units}
              onChange={(e) => setUnits(e.target.value as Units)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            >
              <option value="metric">Metric (kg, cm, ml)</option>
              <option value="imperial">Imperial (lb, in, fl oz)</option>
            </select>
          </div>

          <div>
            <label htmlFor="settings-birth" className="block text-xs font-semibold text-slate-300">
              Birth Year
            </label>
            <input
              id="settings-birth"
              type="number"
              value={birthYear}
              onChange={(e) => setBirthYear(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="settings-height" className="block text-xs font-semibold text-slate-300">
              Height (cm)
            </label>
            <input
              id="settings-height"
              type="number"
              step="0.5"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="settings-weight" className="block text-xs font-semibold text-slate-300">
              Current Weight (kg)
            </label>
            <input
              id="settings-weight"
              type="number"
              step="0.1"
              value={currentWeightKg}
              onChange={(e) => setCurrentWeightKg(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="settings-goal" className="block text-xs font-semibold text-slate-300">
              Goal Weight (kg)
            </label>
            <input
              id="settings-goal"
              type="number"
              step="0.1"
              value={goalWeightKg}
              onChange={(e) => setGoalWeightKg(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="settings-date" className="block text-xs font-semibold text-slate-300">
              Target Date
            </label>
            <input
              id="settings-date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="settings-activity"
              className="block text-xs font-semibold text-slate-300"
            >
              Activity Level
            </label>
            <select
              id="settings-activity"
              value={activityLevel}
              onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            >
              {ACTIVITY_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {ACTIVITY_LABELS[lvl]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950 p-3 text-sm">
          <input
            type="checkbox"
            checked={scanConsent}
            onChange={(e) => void handleToggleConsent(e.target.checked)}
            className="mt-1 h-4 w-4 accent-emerald-500"
          />
          <span>
            <span className="font-semibold text-slate-100">Scan Training Consent</span>
            <span className="block text-xs text-slate-400">
              Allow saving food scan photos and confirmed dish labels in <code>scan_logs</code>.
            </span>
          </span>
        </label>

        {errorMsg && (
          <p role="alert" className="text-xs font-semibold text-red-300">
            {errorMsg}
          </p>
        )}
        {statusMsg && <p className="text-xs font-semibold text-emerald-400">{statusMsg}</p>}

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      <section className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div>
          <h2 className="text-sm font-bold text-slate-100">Diagnostics</h2>
          <p className="text-xs text-slate-400">Verify Sentry error reporting from the web app.</p>
        </div>
        <CrashTestButton />
      </section>
    </main>
  );
}

export default function WebSettingsPage() {
  const { isLoading, user, profile, setProfile } = useWebAuth();

  if (isLoading) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-12 text-slate-300">
        Loading settings...
      </main>
    );
  }

  if (!user) {
    return <AuthGuardNotice title="Sign in to manage Settings" />;
  }

  return (
    <ProfileSettingsForm
      key={`${user.id}-${profile?.updated_at ?? 'new'}`}
      userId={user.id}
      userEmail={user.email ?? ''}
      profile={profile}
      setProfile={setProfile}
    />
  );
}
