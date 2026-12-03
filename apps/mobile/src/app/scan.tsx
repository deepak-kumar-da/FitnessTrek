import {
  AppError,
  MEAL_TYPES,
  formatIsoDateLocal,
  type BarcodeLookupResult,
  type FoodItem,
  type FoodPrediction,
  type LabelOcrExtracted,
  type MealType,
  type ScanMode,
} from '@fitnesstrek/shared';
import { CameraView, type BarcodeScanningResult, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarcodeResultSheet } from '@/components/scan/BarcodeResultSheet';
import { CameraPermissionCard } from '@/components/scan/CameraPermissionCard';
import { FoodPredictionsSheet } from '@/components/scan/FoodPredictionsSheet';
import { LabelScanSheet } from '@/components/scan/LabelScanSheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAddFoodLogMutation } from '@/hooks/useTracker';
import {
  lookupFoodByBarcode,
  recognizeFoodFromPhoto,
  saveConsentedScanLog,
} from '@/lib/scanService';
import { useAuth } from '@/providers/AuthProvider';

const SCAN_MODES: readonly { mode: ScanMode; label: string }[] = [
  { mode: 'food', label: 'Food' },
  { mode: 'barcode', label: 'Barcode' },
  { mode: 'label', label: 'Food label' },
];

const SUPPORTED_BARCODE_TYPES = [
  'ean13',
  'ean8',
  'upc_a',
  'upc_e',
  'code128',
  'code39',
  'qr',
] as const;

function resolveInitialMode(param: string | string[] | undefined): ScanMode {
  const val = Array.isArray(param) ? param[0] : param;
  if (val === 'barcode' || val === 'label' || val === 'food') {
    return val;
  }
  return 'food';
}

function resolveInitialMeal(param: string | string[] | undefined): MealType {
  const val = Array.isArray(param) ? param[0] : param;
  if (val && MEAL_TYPES.includes(val as MealType)) {
    return val as MealType;
  }
  return 'lunch';
}

export default function ScanScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; meal?: string; date?: string }>();
  const { user, profile } = useAuth();

  const dateIso =
    (Array.isArray(params.date) ? params.date[0] : params.date) ?? formatIsoDateLocal();
  const initialMeal = resolveInitialMeal(params.meal);
  const addFoodMutation = useAddFoodLogMutation(user?.id ?? '', dateIso);

  const [mode, setMode] = useState<ScanMode>(() => resolveInitialMode(params.mode));
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const barcodeScanLockRef = useRef(false);

  // Barcode state
  const [manualBarcodeText, setManualBarcodeText] = useState('');
  const [activeBarcode, setActiveBarcode] = useState<string | null>(null);
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const [barcodeResult, setBarcodeResult] = useState<BarcodeLookupResult | null>(null);

  // Food / Label photo state
  const [capturedPhoto, setCapturedPhoto] = useState<{
    uri: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [recognitionLoading, setRecognitionLoading] = useState(false);
  const [recognitionError, setRecognitionError] = useState<string | null>(null);
  const [predictions, setPredictions] = useState<FoodPrediction[]>([]);
  const [labelExtracted, setLabelExtracted] = useState<LabelOcrExtracted | undefined>(undefined);
  const [labelInfoMessage, setLabelInfoMessage] = useState<string | null>(null);
  const [manualLabelMode, setManualLabelMode] = useState(false);

  const [capturing, setCapturing] = useState(false);
  const [loggingFood, setLoggingFood] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  const resetResultsForMode = (nextMode: ScanMode): void => {
    setMode(nextMode);
    setActiveBarcode(null);
    setBarcodeResult(null);
    setBarcodeError(null);
    barcodeScanLockRef.current = false;
    setCapturedPhoto(null);
    setPredictions([]);
    setRecognitionError(null);
    setLabelExtracted(undefined);
    setLabelInfoMessage(null);
    setManualLabelMode(false);
    setLogError(null);
  };

  const runBarcodeLookup = async (rawCode: string): Promise<void> => {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      setBarcodeError('Enter or scan a valid barcode.');
      return;
    }

    setActiveBarcode(trimmed);
    setBarcodeLoading(true);
    setBarcodeError(null);
    setBarcodeResult(null);
    setLogError(null);

    try {
      const result = await lookupFoodByBarcode(trimmed);
      setBarcodeResult(result);
    } catch (error) {
      setBarcodeError(
        error instanceof AppError ? error.userMessage : 'Could not look up this barcode.',
      );
    } finally {
      setBarcodeLoading(false);
    }
  };

  const handleBarcodeScanned = (event: BarcodeScanningResult): void => {
    if (mode !== 'barcode' || barcodeScanLockRef.current || activeBarcode) {
      return;
    }
    const raw = event.data?.trim();
    if (!raw) {
      return;
    }
    barcodeScanLockRef.current = true;
    void runBarcodeLookup(raw);
  };

  const runPhotoAnalysis = async (
    photo: { uri: string; base64: string; mimeType: string },
    targetMode: 'food' | 'label',
  ): Promise<void> => {
    setCapturedPhoto(photo);
    setRecognitionLoading(true);
    setRecognitionError(null);
    setLogError(null);

    try {
      const response = await recognizeFoodFromPhoto({
        imageBase64: photo.base64,
        mimeType: photo.mimeType,
        mode: targetMode,
      });

      if (targetMode === 'label') {
        setLabelExtracted(response.extracted);
        setLabelInfoMessage(
          response.extracted
            ? 'Review extracted values below and confirm portion before logging.'
            : 'No label fields detected. Enter nutrition facts manually below.',
        );
      } else {
        setPredictions(response.predictions);
        if (response.predictions.length === 0) {
          setRecognitionError(
            'Could not identify top dishes cleanly. Search the foods table below or retake photo.',
          );
        }
      }
    } catch (error) {
      const msg =
        error instanceof AppError
          ? error.userMessage
          : 'Could not recognize image. Retry or enter nutrition manually.';
      if (targetMode === 'label') {
        setLabelInfoMessage(msg);
      } else {
        setRecognitionError(msg);
      }
    } finally {
      setRecognitionLoading(false);
    }
  };

  const handleCapturePhoto = async (): Promise<void> => {
    if (!cameraRef.current || capturing) {
      return;
    }
    setCapturing(true);
    setLogError(null);
    try {
      const pic = await cameraRef.current.takePictureAsync({
        quality: 0.7,
        base64: true,
        skipProcessing: false,
      });
      if (!pic?.uri || !pic.base64) {
        setLogError('Could not capture photo. Please try again.');
        return;
      }
      const photo = {
        uri: pic.uri,
        base64: pic.base64,
        mimeType: 'image/jpeg',
      };
      await runPhotoAnalysis(photo, mode === 'label' ? 'label' : 'food');
    } catch {
      setLogError('Camera capture failed. Retry or pick a photo from your library.');
    } finally {
      setCapturing(false);
    }
  };

  const handlePickFromLibrary = async (): Promise<void> => {
    setLogError(null);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
        base64: true,
      });
      if (res.canceled || !res.assets?.[0]) {
        return;
      }
      const asset = res.assets[0];
      if (!asset.base64) {
        setLogError('Selected image did not include image data. Try another photo.');
        return;
      }
      const photo = {
        uri: asset.uri,
        base64: asset.base64,
        mimeType: asset.mimeType ?? 'image/jpeg',
      };
      if (mode === 'barcode') {
        setMode('food');
        await runPhotoAnalysis(photo, 'food');
      } else {
        await runPhotoAnalysis(photo, mode === 'label' ? 'label' : 'food');
      }
    } catch {
      setLogError('Could not open photo library.');
    }
  };

  const handleConfirmAndLogFood = async (payload: {
    food: FoodItem;
    mealType: MealType;
    quantity: number;
    servingGrams: number;
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    serving: string;
    predictedLabel?: string | null;
    confirmedLabel?: string;
    confidence?: number | null;
  }): Promise<void> => {
    if (!user?.id) {
      setLogError('Sign in to log food.');
      return;
    }

    setLoggingFood(true);
    setLogError(null);
    try {
      await addFoodMutation.mutateAsync({
        food_id: payload.food.id || null,
        meal_type: payload.mealType,
        quantity: payload.quantity,
        name: payload.food.name,
        kcal: payload.kcal,
        protein: payload.protein,
        carbs: payload.carbs,
        fat: payload.fat,
        serving: payload.serving,
      });

      if (mode === 'food' && capturedPhoto?.base64) {
        void saveConsentedScanLog({
          userId: user.id,
          profile,
          imageBase64: capturedPhoto.base64,
          predictedLabel: payload.predictedLabel ?? null,
          confirmedLabel: payload.confirmedLabel ?? payload.food.name,
          confidence: payload.confidence ?? null,
        });
      }

      router.back();
    } catch (error) {
      setLogError(
        error instanceof AppError ? error.userMessage : 'Could not save food log. Please retry.',
      );
    } finally {
      setLoggingFood(false);
    }
  };

  const isPermissionGranted = Boolean(permission?.granted);
  const canAskAgain = permission?.canAskAgain ?? true;
  const showingResultSheet =
    (mode === 'barcode' && activeBarcode !== null) ||
    (mode === 'food' && capturedPhoto !== null) ||
    (mode === 'label' && (capturedPhoto !== null || manualLabelMode));

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Close scanner"
          >
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
          <ThemedText type="subtitle">Camera Scanner</ThemedText>
          <View style={styles.topBarSpacer} />
        </View>

        <View style={styles.modeRow}>
          {SCAN_MODES.map((item) => {
            const active = mode === item.mode;
            return (
              <Pressable
                key={item.mode}
                onPress={() => resetResultsForMode(item.mode)}
                style={[styles.modePill, active && styles.modePillActive]}
                accessibilityRole="button"
                accessibilityLabel={`${item.label} mode`}
              >
                <Text style={[styles.modeText, active && styles.modeTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {logError && (
          <View style={styles.bannerError} accessibilityRole="alert">
            <Text style={styles.bannerErrorText}>{logError}</Text>
          </View>
        )}

        <View style={styles.body}>
          {mode === 'barcode' && activeBarcode !== null ? (
            <BarcodeResultSheet
              key={`${activeBarcode}-${barcodeResult?.food?.id ?? (barcodeResult?.found ? 'found' : 'none')}`}
              barcode={activeBarcode}
              lookupResult={barcodeResult}
              loading={barcodeLoading}
              errorMessage={barcodeError}
              initialMealType={initialMeal}
              submitting={loggingFood}
              onRetryLookup={() => void runBarcodeLookup(activeBarcode)}
              onScanAnother={() => {
                setActiveBarcode(null);
                setBarcodeResult(null);
                setBarcodeError(null);
                barcodeScanLockRef.current = false;
              }}
              onOpenManualSearch={() =>
                router.replace(`/food-search?meal=${initialMeal}&date=${dateIso}`)
              }
              onConfirmLog={handleConfirmAndLogFood}
            />
          ) : mode === 'food' && capturedPhoto !== null ? (
            <FoodPredictionsSheet
              key={`${capturedPhoto.uri}-${predictions.map((p) => p.label).join('|')}`}
              imageUri={capturedPhoto.uri}
              predictions={predictions}
              loading={recognitionLoading}
              errorMessage={recognitionError}
              consentEnabled={Boolean(profile?.scan_training_consent)}
              initialMealType={initialMeal}
              submitting={loggingFood}
              onRetryRecognition={() => void runPhotoAnalysis(capturedPhoto, 'food')}
              onRetakePhoto={() => {
                setCapturedPhoto(null);
                setPredictions([]);
                setRecognitionError(null);
              }}
              onConfirmLog={handleConfirmAndLogFood}
            />
          ) : mode === 'label' && (capturedPhoto !== null || manualLabelMode) ? (
            <LabelScanSheet
              key={`${capturedPhoto?.uri ?? 'manual'}-${labelExtracted?.name ?? 'none'}-${String(labelExtracted?.kcal_per_100g ?? '')}`}
              imageUri={capturedPhoto?.uri ?? null}
              extracted={labelExtracted}
              loading={recognitionLoading}
              infoMessage={labelInfoMessage}
              initialMealType={initialMeal}
              submitting={loggingFood}
              onRetake={() => {
                setCapturedPhoto(null);
                setManualLabelMode(false);
                setLabelExtracted(undefined);
                setLabelInfoMessage(null);
              }}
              onConfirmLog={handleConfirmAndLogFood}
            />
          ) : !permission ? (
            <View style={styles.centered}>
              <ActivityIndicator color="#10B981" size="large" />
            </View>
          ) : !isPermissionGranted ? (
            <CameraPermissionCard
              canAskAgain={canAskAgain}
              onRequestPermission={() => void requestPermission()}
              onPickFromLibrary={() => void handlePickFromLibrary()}
              onManualEntry={() => {
                if (mode === 'label') {
                  setManualLabelMode(true);
                } else {
                  router.push(`/food-search?meal=${initialMeal}&date=${dateIso}`);
                }
              }}
            />
          ) : (
            <View style={styles.cameraContainer}>
              <CameraView
                ref={cameraRef}
                style={styles.cameraPreview}
                facing="back"
                barcodeScannerSettings={
                  mode === 'barcode' ? { barcodeTypes: [...SUPPORTED_BARCODE_TYPES] } : undefined
                }
                onBarcodeScanned={mode === 'barcode' ? handleBarcodeScanned : undefined}
              />

              <View style={styles.overlayControls}>
                {mode === 'barcode' ? (
                  <View style={styles.barcodeGuide}>
                    <Text style={styles.guideText}>Align barcode inside frame or enter below</Text>
                    <View style={styles.manualBarcodeRow}>
                      <TextInput
                        value={manualBarcodeText}
                        onChangeText={setManualBarcodeText}
                        placeholder="Enter barcode digits..."
                        placeholderTextColor="#94A3B8"
                        style={styles.barcodeInput}
                        accessibilityLabel="Enter barcode manually"
                      />
                      <Pressable
                        onPress={() => void runBarcodeLookup(manualBarcodeText)}
                        style={styles.lookupButton}
                        accessibilityRole="button"
                        accessibilityLabel="Lookup barcode"
                      >
                        <Text style={styles.lookupButtonText}>Lookup</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={styles.captureRow}>
                    <Pressable
                      onPress={() => void handlePickFromLibrary()}
                      style={styles.libraryButton}
                      accessibilityRole="button"
                      accessibilityLabel="Choose Photo from Library"
                    >
                      <Text style={styles.libraryButtonText}>Library</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => void handleCapturePhoto()}
                      disabled={capturing}
                      style={styles.shutterButton}
                      accessibilityRole="button"
                      accessibilityLabel={
                        mode === 'food' ? 'Capture Food Photo' : 'Capture Nutrition Label'
                      }
                    >
                      <View style={styles.shutterInner} />
                    </Pressable>

                    {mode === 'label' ? (
                      <Pressable
                        onPress={() => setManualLabelMode(true)}
                        style={styles.libraryButton}
                        accessibilityRole="button"
                      >
                        <Text style={styles.libraryButtonText}>Manual</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={() =>
                          router.push(`/food-search?meal=${initialMeal}&date=${dateIso}`)
                        }
                        style={styles.libraryButton}
                        accessibilityRole="button"
                      >
                        <Text style={styles.libraryButtonText}>Search</Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            </View>
          )}

          {!showingResultSheet && mode === 'barcode' && !isPermissionGranted && (
            <View style={styles.manualBarcodeFallback}>
              <Text style={styles.guideText}>Enter Barcode Manually</Text>
              <View style={styles.manualBarcodeRow}>
                <TextInput
                  value={manualBarcodeText}
                  onChangeText={setManualBarcodeText}
                  placeholder="e.g., 737628064502"
                  placeholderTextColor="#94A3B8"
                  style={styles.barcodeInput}
                  accessibilityLabel="Manual barcode fallback input"
                />
                <Pressable
                  onPress={() => void runBarcodeLookup(manualBarcodeText)}
                  style={styles.lookupButton}
                  accessibilityRole="button"
                >
                  <Text style={styles.lookupButtonText}>Lookup</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#020617' },
  safeArea: { flex: 1, paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  closeButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#1E293B',
  },
  closeText: { color: '#10B981', fontSize: 14, fontWeight: '700' },
  topBarSpacer: { width: 56 },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 4,
    gap: 6,
  },
  modePill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  modePillActive: { backgroundColor: '#10B981' },
  modeText: { color: '#94A3B8', fontSize: 14, fontWeight: '700' },
  modeTextActive: { color: '#052E16' },
  bannerError: {
    borderRadius: 10,
    padding: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
  },
  bannerErrorText: { color: '#FCA5A5', fontSize: 13, fontWeight: '600' },
  body: { flex: 1, gap: 12 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  cameraContainer: {
    flex: 1,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  cameraPreview: { flex: 1 },
  overlayControls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
  },
  barcodeGuide: { gap: 10 },
  guideText: { color: '#E2E8F0', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  manualBarcodeRow: { flexDirection: 'row', gap: 8 },
  barcodeInput: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  lookupButton: {
    borderRadius: 10,
    backgroundColor: '#10B981',
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  lookupButtonText: { color: '#052E16', fontSize: 14, fontWeight: '800' },
  captureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  shutterButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  shutterInner: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#10B981',
  },
  libraryButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  libraryButtonText: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  manualBarcodeFallback: {
    borderRadius: 14,
    padding: 14,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    gap: 8,
  },
});
