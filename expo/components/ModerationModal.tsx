import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import colors from '@/constants/colors';
import Button from '@/components/Button';
import { useSettingsStore } from '@/store/settingsStore';
import { useBetStore } from '@/store/betStore';
import { showAlert } from '@/utils/alert';

export interface ModerationTarget {
  userId: string;
  username: string;
  betId?: string | null;
}

const REASONS = ['Beleidigung oder Hass', 'Anstößiger Name, Bild oder Text', 'Illegaler oder gefährlicher Einsatz', 'Betrug oder Schummeln', 'Spam'];

export default function ModerationModal({ target, onClose }: { target: ModerationTarget | null; onClose: () => void }) {
  const { blocked, report, setBlocked } = useSettingsStore();
  const fetchBets = useBetStore((s) => s.fetchBets);
  const [busy, setBusy] = useState(false);
  if (!target) return null;
  const isBlocked = blocked.some((b) => b.id === target.userId);

  const run = async (action: () => Promise<string | null>, title: string, message: string) => {
    setBusy(true);
    const error = await action();
    setBusy(false);
    onClose();
    if (error) showAlert('Nicht möglich', error);
    else showAlert(title, message);
  };

  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ScrollView style={styles.sheet} contentContainerStyle={styles.content}>
          <Text style={styles.title}>{target.username} melden</Text>
          {REASONS.map((reason) => (
            <TouchableOpacity
              key={reason}
              style={styles.option}
              disabled={busy}
              accessibilityRole="button"
              onPress={() => run(() => report(target.userId, target.betId ?? null, reason), 'Danke für die Meldung', 'Wir prüfen sie so schnell wie möglich.')}
            >
              <Text style={styles.optionText}>{reason}</Text>
            </TouchableOpacity>
          ))}
          <Button
            title={isBlocked ? 'Blockierung aufheben' : `${target.username} blockieren`}
            variant="danger"
            loading={busy}
            onPress={() => run(
              async () => {
                const error = await setBlocked(target.userId, !isBlocked);
                await fetchBets();
                return error;
              },
              isBlocked ? 'Blockierung aufgehoben' : 'Blockiert',
              isBlocked ? `Du siehst ${target.username} wieder.` : 'Ihr könnt keine neuen Wetten miteinander eingehen, und du siehst keine neuen Wetten dieser Person.'
            )}
          />
          <Button title="Abbrechen" variant="ghost" onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  sheet: { flexGrow: 0, maxHeight: '90%', backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.border },
  content: { padding: 20, paddingBottom: 36, gap: 8 },
  title: { color: colors.text, fontSize: 18, fontWeight: '900', marginBottom: 4 },
  option: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14 },
  optionText: { color: colors.text, fontSize: 15, fontWeight: '600' },
});
