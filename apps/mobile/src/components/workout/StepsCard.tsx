import { DEFAULT_DAILY_STEP_GOAL, estimateStepsBurnKcal } from '@fitnesstrek/shared';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { isHealthConnectFeatureEnabled } from '@/lib/featureFlags';
import {
  openHealthConnectSettingsSafely,
  syncStepsFromHealthConnect,
  type HealthConnectSyncStatus,
} from '@/lib/healthConnect';

export interface StepsCardProps {
  dateIso: string;
  totalSteps: number;
  weightKg: number;
  isSaving: boolean;
  onSaveSteps: (payload: { steps: number; burnedKcal: number; name: string }) => void;
}

export function StepsCard({
  dateIso,
  totalSteps,
  weightKg,
  isSaving,
  onSaveSteps,
}: StepsCardProps) {
  const hcEnabled = isHealthConnectFeatureEnabled();
  const [editingManual, setEditingManual] = useState(false);
  const [stepsInput, setStepsInput] = useState(totalSteps > 0 ? String(totalSteps) : '');
  const [includeBurnInBudget, setIncludeBurnInBudget] = useState(true);
  const [syncingHc, setSyncingHc] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<HealthConnectSyncStatus | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const progressRatio = Math.min(1, Math.max(0, totalSteps / DEFAULT_DAILY_STEP_GOAL));
  const parsedManualSteps = Number(stepsInput);

  const previewKcal = useMemo(() => {
    if (!Number.isFinite(parsedManualSteps) || parsedManualSteps < 0) {
      return 0;
    }
    return includeBurnInBudget ? estimateStepsBurnKcal(Math.round(parsedManualSteps), weightKg) : 0;
  }, [includeBurnInBudget, parsedManualSteps, weightKg]);

  const handleOpenManual = (): void => {
    setStepsInput(totalSteps > 0 ? String(totalSteps) : '');
    setValidationError(null);
    setEditingManual(true);
  };

  const handleSaveManual = (): void => {
    const steps = Math.round(Number(stepsInput));
    if (!Number.isFinite(Number(stepsInput)) || steps < 0 || steps > 200000) {
      setValidationError('Enter a valid step count between 0 and 200,000.');
      return;
    }
    const burned = includeBurnInBudget ? estimateStepsBurnKcal(steps, weightKg) : 0;
    onSaveSteps({
      steps,
      burnedKcal: burned,
      name: 'Daily Steps (Manual)',
    });
    setEditingManual(false);
    setValidationError(null);
  };

  const handleSyncHealthConnect = async (): Promise<void> => {
    setSyncingHc(true);
    setStatusMessage(null);
    try {
      const result = await syncStepsFromHealthConnect(dateIso);
      setSyncStatus(result.status);
      setStatusMessage(result.message);
      if (result.status === 'success' && result.steps !== null) {
        const burned = includeBurnInBudget ? estimateStepsBurnKcal(result.steps, weightKg) : 0;
        onSaveSteps({
          steps: result.steps,
          burnedKcal: burned,
          name: 'Daily Steps (Health Connect)',
        });
      }
    } finally {
      setSyncingHc(false);
    }
  };

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleColumn}>
          <ThemedText type="subtitle">Steps</ThemedText>
          <Text style={styles.stepTotal} accessibilityLabel="Daily step total">
            {totalSteps.toLocaleString()} / {DEFAULT_DAILY_STEP_GOAL.toLocaleString()} steps
          </Text>
        </View>

        <View style={styles.buttonGroup}>
          {hcEnabled && (
            <Pressable
              onPress={() => void handleSyncHealthConnect()}
              disabled={syncingHc || isSaving}
              style={styles.hcButton}
              accessibilityRole="button"
              accessibilityLabel="Sync Health Connect Steps"
            >
              <Text style={styles.hcButtonText}>
                {syncingHc ? 'Syncing...' : 'Sync Health Connect'}
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={handleOpenManual}
            style={styles.manualButton}
            accessibilityRole="button"
            accessibilityLabel="Enter Steps Manually"
          >
            <Text style={styles.manualButtonText}>Enter Steps</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(progressRatio * 100)}%` }]} />
      </View>

      {!hcEnabled && (
        <Text style={styles.flagHint}>
          Health Connect sync is disabled by feature flag; manual entry is active.
        </Text>
      )}

      {statusMessage && (
        <View
          style={[
            styles.statusBanner,
            syncStatus === 'permission_denied' || syncStatus === 'error'
              ? styles.statusWarn
              : styles.statusInfo,
          ]}
        >
          <Text style={styles.statusText}>{statusMessage}</Text>
          {syncStatus === 'permission_denied' && (
            <Pressable
              onPress={() => openHealthConnectSettingsSafely()}
              accessibilityRole="button"
              style={styles.settingsLink}
            >
              <Text style={styles.settingsLinkText}>Open Health Connect Settings</Text>
            </Pressable>
          )}
        </View>
      )}

      {editingManual && (
        <View style={styles.editor}>
          <TextInput
            value={stepsInput}
            onChangeText={(text) => {
              setStepsInput(text);
              setValidationError(null);
            }}
            keyboardType="number-pad"
            placeholder="e.g. 7500"
            placeholderTextColor="#64748B"
            style={styles.input}
            accessibilityLabel="Manual step count input"
          />

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>
              Count estimated burn ({previewKcal} kcal) in Tracker
            </Text>
            <Switch value={includeBurnInBudget} onValueChange={setIncludeBurnInBudget} />
          </View>

          {validationError && <Text style={styles.errorText}>{validationError}</Text>}

          <View style={styles.editorActions}>
            <Pressable
              onPress={() => setEditingManual(false)}
              style={styles.cancelButton}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSaveManual}
              disabled={isSaving}
              style={styles.saveButton}
              accessibilityRole="button"
              accessibilityLabel="Save Manual Steps"
            >
              <Text style={styles.saveText}>{isSaving ? 'Saving...' : 'Save Steps'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 14, gap: 10 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  titleColumn: { flex: 1, gap: 2 },
  stepTotal: { color: '#E2E8F0', fontSize: 13, fontWeight: '600' },
  buttonGroup: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' },
  hcButton: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  hcButtonText: { color: '#38BDF8', fontSize: 12, fontWeight: '700' },
  manualButton: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  manualButtonText: { color: '#10B981', fontSize: 12, fontWeight: '700' },
  track: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#38BDF8',
  },
  flagHint: { color: '#94A3B8', fontSize: 11 },
  statusBanner: {
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  statusWarn: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  statusInfo: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: '#38BDF8',
  },
  statusText: { color: '#E2E8F0', fontSize: 12 },
  settingsLink: { alignSelf: 'flex-start' },
  settingsLinkText: { color: '#FBBF24', fontSize: 12, fontWeight: '700' },
  editor: { backgroundColor: '#0F172A', borderRadius: 12, padding: 12, gap: 10 },
  input: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#F8FAFC',
    fontSize: 15,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  switchLabel: { flex: 1, color: '#CBD5E1', fontSize: 12 },
  errorText: { color: '#FCA5A5', fontSize: 12 },
  editorActions: { flexDirection: 'row', gap: 8 },
  cancelButton: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#1E293B',
  },
  cancelText: { color: '#E2E8F0', fontSize: 13, fontWeight: '700' },
  saveButton: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#10B981',
  },
  saveText: { color: '#052E16', fontSize: 13, fontWeight: '800' },
});
