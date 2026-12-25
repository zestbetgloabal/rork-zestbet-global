import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, Share } from 'react-native';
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
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async () => {
    await Clipboard.setStringAsync(code);
    setCopied(true);
  }, [code]);

  const share = useCallback(async () => {
    try {
      await Share.share({ message });
    } catch {
      // Teilen nicht verfügbar (z. B. Web) – dann kopieren
      await copy();
    }
  }, [message, copy]);

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.code} selectable testID="invite-code">{code}</Text>
      <Button title="Einladungs-Code teilen" onPress={share} />
      <Button title={copied ? 'Kopiert ✓' : 'Code kopieren'} onPress={copy} variant="outline" />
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
  label: { color: colors.textSecondary, fontSize: 13, textAlign: 'center' },
  code: { color: colors.primary, fontSize: 28, fontWeight: '900', textAlign: 'center', letterSpacing: 2 },
});
