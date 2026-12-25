import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, TextInput, StyleSheet, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, useRouter } from 'expo-router';
import { Mail, CheckCircle, KeyRound } from 'lucide-react-native';
import colors from '@/constants/colors';
import Button from '@/components/Button';
import { useAuthStore } from '@/store/authStore';

export default function EmailVerificationScreen() {
  const router = useRouter();
  const { verifyEmail, isLoading, error, clearError, pendingEmail } = useAuthStore();
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Dev-Modus: Code direkt aus dem lokalen Speicher lesen und anzeigen
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        if (!pendingEmail) return;
        const storedUsers = await AsyncStorage.getItem('zest-users');
        const users = storedUsers ? JSON.parse(storedUsers) : [];
        const user = users.find((u: { email: string }) => u.email === pendingEmail.toLowerCase().trim());
        if (active && user?.verificationCode) setDevCode(String(user.verificationCode));
      } catch (e) {
        console.warn('Dev-Code konnte nicht gelesen werden:', e);
      }
    })();
    return () => { active = false; };
  }, [pendingEmail]);

  const handleAutofill = useCallback(() => {
    if (devCode) {
      setCode(devCode);
      setDevCode(null);
    }
  }, [devCode]);

  const handleVerify = useCallback(async () => {
    clearError();
    const success = await verifyEmail(code);
    if (success) {
      setVerified(true);
      setTimeout(() => {
        router.replace('/(tabs)');
      }, 1500);
    }
  }, [code, verifyEmail, clearError, router]);

  if (verified) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ title: 'Verifizierung', headerShown: false }} />
        <View style={styles.successContainer}>
          <CheckCircle size={64} color={colors.success} />
          <Text style={styles.successTitle}>E-Mail bestätigt!</Text>
          <Text style={styles.successSub}>Willkommen bei ZestBet 🎯</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Verifizierung', headerShown: false }} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <View style={styles.content}>
          <View style={styles.iconCircle}>
            <Mail size={32} color={colors.primary} />
          </View>

          <Text style={styles.title}>E-Mail bestätigen</Text>
          <Text style={styles.subtitle}>
            Wir haben einen 6-stelligen Code an{'\n'}
            <Text style={styles.emailHighlight}>{pendingEmail ?? 'deine E-Mail'}</Text>
            {' '}gesendet.
          </Text>

          {devCode ? (
            <TouchableOpacity
              style={styles.devHint}
              onPress={handleAutofill}
              activeOpacity={0.7}
              testID="dev-code-box"
            >
              <Text style={styles.devHintTitle}>💡 Dev-Modus: Dein Code ist {devCode}</Text>
              <View style={styles.devHintButton}>
                <KeyRound size={14} color="#000" />
                <Text style={styles.devHintButtonText}>Code automatisch eintragen</Text>
              </View>
            </TouchableOpacity>
          ) : null}

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <TextInput
            ref={inputRef}
            style={styles.codeInput}
            placeholder="000000"
            placeholderTextColor={colors.textMuted}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            textAlign="center"
            autoFocus
            testID="verify-code"
          />

          <Button
            title="Bestätigen"
            onPress={handleVerify}
            loading={isLoading}
            disabled={code.length !== 6}
            size="large"
            testID="verify-submit"
          />

          <Button
            title="Zurück zum Login"
            onPress={() => router.back()}
            variant="ghost"
            testID="verify-back"
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 16,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: '900' as const,
    color: colors.text,
    textAlign: 'center' as const,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center' as const,
    lineHeight: 20,
  },
  emailHighlight: {
    color: colors.primary,
    fontWeight: '600' as const,
  },
  devHint: {
    backgroundColor: colors.warning + '15',
    borderWidth: 1,
    borderColor: colors.warning + '40',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center' as const,
    gap: 8,
  },
  devHintTitle: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: colors.warning,
    textAlign: 'center' as const,
  },
  devHintButton: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    backgroundColor: colors.warning,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  devHintButtonText: {
    color: '#000',
    fontWeight: '700' as const,
    fontSize: 13,
  },
  errorBox: {
    backgroundColor: colors.error + '15',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.error + '30',
  },
  errorText: {
    color: colors.error,
    fontSize: 13,
    textAlign: 'center' as const,
  },
  codeInput: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 32,
    fontWeight: '800' as const,
    letterSpacing: 12,
    paddingVertical: 18,
    paddingHorizontal: 20,
  },
  successContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: '900' as const,
    color: colors.success,
  },
  successSub: {
    fontSize: 16,
    color: colors.textSecondary,
  },
});
