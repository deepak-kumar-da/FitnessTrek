import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

export interface CameraPermissionCardProps {
  canAskAgain: boolean;
  onRequestPermission: () => void;
  onPickFromLibrary: () => void;
  onManualEntry: () => void;
}

export function CameraPermissionCard({
  canAskAgain,
  onRequestPermission,
  onPickFromLibrary,
  onManualEntry,
}: CameraPermissionCardProps) {
  return (
    <View style={styles.card} accessibilityRole="alert">
      <Text style={styles.title}>Camera Access Needed</Text>
      <Text style={styles.body}>
        {canAskAgain
          ? 'Allow camera access to scan packaged barcodes, food photos, and nutrition labels.'
          : 'Camera permission was denied in device settings. Open Settings to enable it, or choose a photo / enter items manually below.'}
      </Text>

      <View style={styles.actions}>
        {canAskAgain ? (
          <Pressable
            onPress={onRequestPermission}
            style={styles.primaryButton}
            accessibilityRole="button"
            accessibilityLabel="Allow Camera Access"
          >
            <Text style={styles.primaryButtonText}>Allow Camera</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => void Linking.openSettings()}
            style={styles.primaryButton}
            accessibilityRole="button"
            accessibilityLabel="Open Device Settings"
          >
            <Text style={styles.primaryButtonText}>Open Settings</Text>
          </Pressable>
        )}

        <Pressable
          onPress={onPickFromLibrary}
          style={styles.secondaryButton}
          accessibilityRole="button"
          accessibilityLabel="Choose Photo from Library"
        >
          <Text style={styles.secondaryButtonText}>Choose Photo from Library</Text>
        </Pressable>

        <Pressable
          onPress={onManualEntry}
          style={styles.secondaryButton}
          accessibilityRole="button"
          accessibilityLabel="Enter Barcode or Food Manually"
        >
          <Text style={styles.secondaryButtonText}>Enter Barcode / Search Manually</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 20,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    gap: 12,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
  },
  body: {
    color: '#CBD5E1',
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    gap: 10,
    marginTop: 4,
  },
  primaryButton: {
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#052E16',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryButtonText: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
});
