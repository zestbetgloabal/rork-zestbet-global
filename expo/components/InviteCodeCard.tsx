import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, Share, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import colors from '@/constants/colors';
import Button from '@/components/Button';

interface Props {
  code: string;
  /** Text, der beim Teilen verschickt wird */
  message: string;
  label?: string;
}

export default function InviteCodeCard({ code, message, label = 'Einladungs-Code' }: Props) {
  const [feedback, setFeedback] = useState<string | null>(null);

  const copy = useCallback(async () => {
    const ok = await Clipboard.setStringAsync(code).catch(() => false);
    setFeedback(ok ? 'Code kopiert!' : 'Kopieren nicht möglich – markiere den Code oben.');
  }, [code]);

  const share = useCallback(async () => {
    if (Platform.OS === 'web') {
      await copy();
      return;
    }
    try {
      await Share.share({ message });
    } catch {
      await copy();
    }
  }, [message, copy]);

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.code} selectable testID="invite-code">{code}</Text>
      <Button title="Einladungs-Code teilen" onPress={share} />
      <Button title="Code kopieren" onPress={copy} variant="outline" />
      {feedback && <Text style={styles.feedback} accessibilityLiveRegion="polite">{feedback}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.primary + '40',
  },
  feedback: { color: colors.success, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  label: { color: colors.textSecondary, fontSize: 13, textAlign: 'center' },
  code: { color: colors.primary, fontSize: 28, fontWeight: '900', textAlign: 'center', letterSpacing: 2 },
});
