import { APP_NAME, AppError, validateEmail, validatePassword } from '@fitnesstrek/shared';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { signInWithEmail, signInWithGoogleOAuth, signUpWithEmail } from '@/lib/profileService';
import { useAuth } from '@/providers/AuthProvider';

export default function SignInScreen() {
  const { isConfigured } = useAuth();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleEmailSubmit = async (): Promise<void> => {
    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }
    const passwordErr = validatePassword(password);
    if (passwordErr) {
      setErrorMessage(passwordErr);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      if (mode === 'signIn') {
        await signInWithEmail(email, password);
      } else {
        const res = await signUpWithEmail(email, password);
        if (res.needsEmailConfirmation) {
          setInfoMessage('Check your inbox to confirm your email address, then sign in.');
        }
      }
    } catch (error) {
      setErrorMessage(
        error instanceof AppError ? error.userMessage : 'Authentication failed. Please retry.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async (): Promise<void> => {
    setSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      await signInWithGoogleOAuth();
    } catch (error) {
      setErrorMessage(
        error instanceof AppError ? error.userMessage : 'Google sign-in failed. Please retry.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.header}>
              <ThemedText type="title">{APP_NAME}</ThemedText>
              <ThemedText type="small" style={styles.subtitle}>
                Track calories, macros, and workouts on your terms.
              </ThemedText>
            </View>

            {!isConfigured && (
              <View style={styles.warningBox} accessibilityRole="alert">
                <Text style={styles.warningText}>
                  Supabase keys are not configured. Set EXPO_PUBLIC_SUPABASE_URL and
                  EXPO_PUBLIC_SUPABASE_ANON_KEY in apps/mobile/.env to enable sign-in.
                </Text>
              </View>
            )}

            <ThemedView type="backgroundElement" style={styles.card}>
              <View style={styles.modeRow}>
                <Pressable
                  onPress={() => {
                    setMode('signIn');
                    setErrorMessage(null);
                  }}
                  style={[styles.modeTab, mode === 'signIn' && styles.modeTabActive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.modeTabText, mode === 'signIn' && styles.modeTabTextActive]}>
                    Sign In
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setMode('signUp');
                    setErrorMessage(null);
                  }}
                  style={[styles.modeTab, mode === 'signUp' && styles.modeTabActive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.modeTabText, mode === 'signUp' && styles.modeTabTextActive]}>
                    Create Account
                  </Text>
                </Pressable>
              </View>

              <View style={styles.fieldGroup}>
                <ThemedText type="small">Email</ThemedText>
                <TextInput
                  testID="email-input"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  placeholder="you@example.com"
                  placeholderTextColor="#64748B"
                  style={styles.input}
                  accessibilityLabel="Email"
                />
              </View>

              <View style={styles.fieldGroup}>
                <ThemedText type="small">Password</ThemedText>
                <TextInput
                  testID="password-input"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoComplete={mode === 'signIn' ? 'password' : 'new-password'}
                  placeholder="Minimum 6 characters"
                  placeholderTextColor="#64748B"
                  style={styles.input}
                  accessibilityLabel="Password"
                />
              </View>

              {errorMessage && (
                <View style={styles.errorBox} accessibilityRole="alert">
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              )}

              {infoMessage && (
                <View style={styles.infoBox}>
                  <Text style={styles.infoText}>{infoMessage}</Text>
                </View>
              )}

              <Pressable
                onPress={() => void handleEmailSubmit()}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.primaryButton,
                  (pressed || submitting) && styles.buttonDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel={mode === 'signIn' ? 'Sign in with email' : 'Create account'}
              >
                {submitting ? (
                  <ActivityIndicator color="#052E16" />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    {mode === 'signIn' ? 'Sign In' : 'Create Account'}
                  </Text>
                )}
              </Pressable>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <ThemedText type="small" style={styles.dividerText}>
                  or
                </ThemedText>
                <View style={styles.dividerLine} />
              </View>

              <Pressable
                onPress={() => void handleGoogleSignIn()}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  (pressed || submitting) && styles.buttonDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
              >
                <Text style={styles.secondaryButtonText}>Continue with Google</Text>
              </Pressable>
            </ThemedView>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 20,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    alignItems: 'center',
    gap: 6,
  },
  subtitle: {
    opacity: 0.75,
    textAlign: 'center',
  },
  card: {
    borderRadius: 16,
    padding: 20,
    gap: 16,
  },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  modeTabActive: {
    backgroundColor: '#10B981',
  },
  modeTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#94A3B8',
  },
  modeTabTextActive: {
    color: '#052E16',
  },
  fieldGroup: {
    gap: 6,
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
  primaryButtonText: {
    color: '#052E16',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: '#475569',
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingVertical: 14,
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
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
  },
  dividerText: {
    opacity: 0.65,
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
  infoBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 10,
    padding: 10,
  },
  infoText: {
    color: '#6EE7B7',
    fontSize: 13,
  },
  warningBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 10,
    padding: 12,
  },
  warningText: {
    color: '#FCD34D',
    fontSize: 13,
    textAlign: 'center',
  },
});
