import { AppError, type Profile } from '@fitnesstrek/shared';
import { QueryClientContext } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useContext, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { deleteAccountAndAllData, exportUserDataAsCsv } from '@/lib/accountService';
import { updateScanTrainingConsent } from '@/lib/scanService';

export interface DataAndAccountCardProps {
  userId: string;
  profile: Profile | null;
  onAccountDeleted: () => Promise<void>;
  onProfileUpdated?: (profile: Profile) => void;
}

export function DataAndAccountCard({
  userId,
  profile,
  onAccountDeleted,
  onProfileUpdated,
}: DataAndAccountCardProps) {
  const router = useRouter();
  const queryClient = useContext(QueryClientContext);

  const [consentSaving, setConsentSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [confirmVisible, setConfirmVisible] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const handleExportCsv = async (): Promise<void> => {
    if (!userId) {
      setErrorMessage('Sign in to export your data.');
      return;
    }
    setExporting(true);
    setErrorMessage(null);
    setExportStatus(null);
    try {
      const result = await exportUserDataAsCsv(userId, profile);
      setExportStatus(`Prepared ${result.filename} (${result.rowCount} log rows).`);
    } catch (error) {
      setErrorMessage(
        error instanceof AppError ? error.userMessage : 'Could not export your CSV data.',
      );
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmDeleteAccount = async (): Promise<void> => {
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      setErrorMessage('Type DELETE to confirm permanent account removal.');
      return;
    }

    setDeleting(true);
    setErrorMessage(null);
    try {
      await deleteAccountAndAllData();
      queryClient?.clear();
      setConfirmVisible(false);
      await onAccountDeleted();
    } catch (error) {
      setErrorMessage(
        error instanceof AppError ? error.userMessage : 'Account deletion failed. Please retry.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleScanConsent = async (nextValue: boolean): Promise<void> => {
    if (!userId) {
      setErrorMessage('Sign in to update scan privacy preferences.');
      return;
    }
    setConsentSaving(true);
    setErrorMessage(null);
    try {
      const saved = await updateScanTrainingConsent(userId, nextValue);
      if (profile && onProfileUpdated) {
        onProfileUpdated({ ...profile, scan_training_consent: saved });
      }
    } catch (error) {
      setErrorMessage(
        error instanceof AppError
          ? error.userMessage
          : 'Could not update scan training consent setting.',
      );
    } finally {
      setConsentSaving(false);
    }
  };

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="subtitle">Data &amp; Privacy</ThemedText>

      <View style={styles.consentRow}>
        <View style={styles.consentCopy}>
          <ThemedText type="smallBold">Scan Training Consent</ThemedText>
          <ThemedText type="small" style={styles.consentHint}>
            Save food scan photos and confirmed dish labels in scan_logs to improve recognition.
          </ThemedText>
        </View>
        <Switch
          value={Boolean(profile?.scan_training_consent)}
          onValueChange={(value) => void handleToggleScanConsent(value)}
          disabled={consentSaving || !profile}
          trackColor={{ false: '#334155', true: '#10B981' }}
          accessibilityLabel="Scan training consent toggle"
        />
      </View>

      <Pressable
        onPress={() => router.push('/legal' as never)}
        style={styles.exportButton}
        accessibilityRole="button"
        accessibilityLabel="Privacy Policy, Terms, and Permissions"
      >
        <Text style={styles.exportText}>Privacy, Terms &amp; Permissions</Text>
      </Pressable>

      <Pressable
        onPress={() => void handleExportCsv()}
        disabled={exporting}
        style={styles.exportButton}
        accessibilityRole="button"
        accessibilityLabel="Export my data as CSV"
      >
        <Text style={styles.exportText}>
          {exporting ? 'Exporting CSV...' : 'Export My Data (CSV)'}
        </Text>
      </Pressable>

      {exportStatus && (
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>{exportStatus}</Text>
        </View>
      )}

      {errorMessage && (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      )}

      <Pressable
        onPress={() => {
          setErrorMessage(null);
          setConfirmText('');
          setConfirmVisible(true);
        }}
        style={styles.deleteTriggerButton}
        accessibilityRole="button"
        accessibilityLabel="Delete account and all data"
      >
        <Text style={styles.deleteTriggerText}>Delete Account and All Data</Text>
      </Pressable>

      <Modal
        visible={confirmVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete Account Permanently?</Text>
            <Text style={styles.modalBody}>
              This removes your profile, all nutrition, water, weight, and workout logs, saved
              favorites, uploaded files, and login credentials. Type DELETE to confirm.
            </Text>

            <TextInput
              value={confirmText}
              onChangeText={(text) => {
                setConfirmText(text);
                setErrorMessage(null);
              }}
              placeholder="Type DELETE"
              placeholderTextColor="#64748B"
              autoCapitalize="characters"
              style={styles.confirmInput}
              accessibilityLabel="Type DELETE to confirm account removal"
            />

            {errorMessage && <Text style={styles.errorText}>{errorMessage}</Text>}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setConfirmVisible(false)}
                disabled={deleting}
                style={styles.cancelButton}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirmDeleteAccount()}
                disabled={deleting}
                style={styles.confirmDeleteButton}
                accessibilityRole="button"
                accessibilityLabel="Confirm Delete Account"
              >
                <Text style={styles.confirmDeleteText}>
                  {deleting ? 'Deleting...' : 'Delete Permanently'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 18, gap: 12 },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  consentCopy: { flex: 1, gap: 4 },
  consentHint: { opacity: 0.75, lineHeight: 17 },
  exportButton: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  exportText: { color: '#38BDF8', fontSize: 14, fontWeight: '700' },
  deleteTriggerButton: {
    borderWidth: 1,
    borderColor: '#EF4444',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  deleteTriggerText: { color: '#FCA5A5', fontSize: 14, fontWeight: '700' },
  infoBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 10,
    padding: 10,
  },
  infoText: { color: '#6EE7B7', fontSize: 12 },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    padding: 10,
  },
  errorText: { color: '#FCA5A5', fontSize: 12 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.8)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  modalTitle: { color: '#F8FAFC', fontSize: 18, fontWeight: '800' },
  modalBody: { color: '#CBD5E1', fontSize: 13, lineHeight: 19 },
  confirmInput: {
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#F8FAFC',
    backgroundColor: '#1E293B',
    fontSize: 15,
    fontWeight: '700',
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#1E293B',
  },
  cancelText: { color: '#E2E8F0', fontWeight: '700', fontSize: 13 },
  confirmDeleteButton: {
    flex: 1.5,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#EF4444',
  },
  confirmDeleteText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
