import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import colors from '@/constants/colors';
import Button from '@/components/Button';
import { useBetStore } from '@/store/betStore';
import { useAuthStore } from '@/store/authStore';
import { HonorDebt } from '@/types';
import { showAlert } from '@/utils/alert';

/** Offene Şeref-Schulden; nur der Gewinner kann „Eingelöst“ tippen */
export default function HonorDebts({ debts, title }: { debts: HonorDebt[]; title: string }) {
  const userId = useAuthStore((s) => s.userId);
  const redeemDebt = useBetStore((s) => s.redeemDebt);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (debts.length === 0) return null;

  const redeem = (debt: HonorDebt) => {
    showAlert('Eingelöst?', `Hast du ${debt.item} von ${debt.debtorName} bekommen?`, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Eingelöst',
        onPress: async () => {
          setBusyId(debt.id);
          const error = await redeemDebt(debt.id);
          setBusyId(null);
          if (error) showAlert('Fehler', error);
        },
      },
    ]);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>{title}</Text>
      {debts.map((d) => (
        <View key={d.id} style={styles.row}>
          <View style={styles.info}>
            <Text style={styles.main}>
              {d.debtorId === userId ? 'Du' : d.debtorName} → {d.creditorId === userId ? 'dir' : d.creditorName}: {d.item}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>{d.betTitle}</Text>
          </View>
          {d.creditorId === userId && (
            <Button title="Eingelöst" size="small" variant="outline" loading={busyId === d.id} onPress={() => redeem(d)} />
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginVertical: 8 },
  heading: { color: colors.textSecondary, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  info: { flex: 1, gap: 2 },
  main: { color: colors.text, fontSize: 15, fontWeight: '700' },
  sub: { color: colors.textSecondary, fontSize: 12 },
});
