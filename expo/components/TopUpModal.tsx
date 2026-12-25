import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { X } from 'lucide-react-native';
import colors from '@/constants/colors';
import Button from '@/components/Button';
import { coinPackages } from '@/constants/mockData';
import { useUserStore } from '@/store/userStore';
import { showAlert } from '@/utils/alert';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** So viele Coins fehlen für die aktuelle Aktion */
  missing?: number;
}

/** Aufladen ohne den Screen zu verlassen – Eingaben bleiben erhalten. */
export default function TopUpModal({ visible, onClose, missing = 0 }: Props) {
  const { user, loadUser, addCoins } = useUserStore();
  const [selected, setSelected] = useState(coinPackages.find((p) => p.popular)?.id ?? coinPackages[0].id);
  const [busy, setBusy] = useState(false);
  const pkg = coinPackages.find((p) => p.id === selected) ?? coinPackages[0];

  const buy = async () => {
    if (!user) return;
    setBusy(true);
    // Erst den Serverstand holen, damit keine Auszahlung überschrieben wird
    await loadUser(user.id);
    const before = useUserStore.getState().user?.zestCoins ?? 0;
    await addCoins(pkg.coins + pkg.bonus);
    const bought = (useUserStore.getState().user?.zestCoins ?? 0) > before;
    setBusy(false);
    if (bought) onClose();
    else showAlert('Aufladen fehlgeschlagen', 'Bitte versuche es erneut.');
  };

  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ScrollView style={styles.sheet} contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <Text style={styles.title}>Coins aufladen</Text>
            <TouchableOpacity onPress={onClose} style={styles.close} accessibilityLabel="Schließen">
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
          <Text style={styles.sub}>
            Guthaben: {user?.zestCoins ?? 0} 🪙{missing > 0 ? ` · Dir fehlen ${missing} Coins` : ''}
          </Text>
          {coinPackages.map((p) => (
            <TouchableOpacity
              key={p.id}
              style={[styles.option, p.id === selected && styles.optionActive]}
              onPress={() => setSelected(p.id)}
              accessibilityState={{ selected: p.id === selected }}
              testID={`topup-${p.id}`}
            >
              <Text style={styles.coins}>{p.coins + p.bonus} 🪙</Text>
              <Text style={styles.price}>{p.price.toFixed(2)} €</Text>
            </TouchableOpacity>
          ))}
          <Button title={`${pkg.coins + pkg.bonus} Coins kaufen`} onPress={buy} loading={busy} size="large" testID="topup-buy" />
          <Text style={styles.note}>Simulierter Kauf – kein Geld wird abgebucht.</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  sheet: { flexGrow: 0, maxHeight: '90%', backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.border },
  content: { padding: 20, paddingBottom: 36, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 20, fontWeight: '900' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sub: { color: colors.textSecondary, fontSize: 13 },
  option: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, padding: 16 },
  optionActive: { borderColor: colors.primary, backgroundColor: colors.primary + '18' },
  coins: { color: colors.text, fontSize: 16, fontWeight: '800' },
  price: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
  note: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
});
