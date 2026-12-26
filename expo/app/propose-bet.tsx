import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { Stack, useRouter, useLocalSearchParams, Href } from 'expo-router';
import colors from '@/constants/colors';
import Button from '@/components/Button';
import InviteCodeCard from '@/components/InviteCodeCard';
import { useBetStore } from '@/store/betStore';
import { useAuthStore } from '@/store/authStore';
import { useUserStore } from '@/store/userStore';
import { useCrewStore } from '@/store/crewStore';
import { betCategories } from '@/constants/mockData';
import { BetCategory, BetKind, BetVisibility, StakeType } from '@/types';
import { showAlert } from '@/utils/alert';
import TopUpModal from '@/components/TopUpModal';

export default function ProposeBetScreen() {
  const router = useRouter();
  const { crewId: initialCrewId } = useLocalSearchParams<{ crewId?: string }>();
  const { createBet } = useBetStore();
  const { userId } = useAuthStore();
  const { user, loadUser } = useUserStore();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<BetCategory>('fun');
  const [daysUntilExpiry, setDaysUntilExpiry] = useState('7');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [visibility, setVisibility] = useState<BetVisibility>(initialCrewId ? 'crew' : 'private');
  const [selectedCrewId, setSelectedCrewId] = useState<string | null>(initialCrewId ?? null);
  const { crews, hasLoaded: crewsLoaded, fetchCrews } = useCrewStore();
  // Mit nur einer Crew ist sie automatisch gewählt
  const crewId = crews.find((c) => c.id === selectedCrewId)?.id ?? (crews.length === 1 ? crews[0].id : null);

  useEffect(() => {
    fetchCrews();
  }, [fetchCrews]);
  const [showTopUp, setShowTopUp] = useState(false);
  const [stakeType, setStakeType] = useState<StakeType>('coins');
  const [forfeit, setForfeit] = useState('');
  const [wantsPool, setWantsPool] = useState(false);
  const [options, setOptions] = useState<string[]>(['', '']);
  const [tipIndex, setTipIndex] = useState<number | null>(null);
  // Gruppentopf gibt es nur in Crews
  const kind: BetKind = visibility === 'crew' && wantsPool ? 'pool' : 'duel';
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  const handleCreate = useCallback(async () => {
    if (!userId || !user) return;

    if (!title.trim()) {
      showAlert('Fehler', 'Bitte gib einen Titel ein.');
      return;
    }
    if (!description.trim()) {
      showAlert('Fehler', 'Bitte gib eine Beschreibung ein.');
      return;
    }

    const betAmount = stakeType === 'coins' ? parseInt(amount, 10) : 0;
    if (stakeType === 'coins') {
      if (isNaN(betAmount) || betAmount < 5) {
        showAlert('Fehler', 'Mindestens 5 Zest-Coins erforderlich.');
        return;
      }
      if (betAmount > (user.zestCoins ?? 0)) {
        setShowTopUp(true);
        return;
      }
    }
    if (stakeType === 'honor_stake' && !forfeit.trim()) {
      showAlert('Einsatz fehlt', 'Wähle Kaffee, Döner, Energy oder schreib deinen eigenen Einsatz.');
      return;
    }

    const poolOptions = options.map((o) => o.trim()).filter(Boolean);
    const tip = tipIndex === null ? '' : (options[tipIndex] ?? '').trim();
    if (kind === 'pool') {
      if (new Set(poolOptions).size < 2) {
        showAlert('Tipps fehlen', 'Gib mindestens 2 verschiedene Tipps vor.');
        return;
      }
      if (!tip) {
        showAlert('Dein Tipp', 'Tippe auf den Kreis neben deinem Tipp.');
        return;
      }
    }

    if (visibility === 'crew' && !crewId) {
      showAlert('Crew wählen', 'Wähle aus, für welche Crew die Wette gilt.');
      return;
    }

    setIsSubmitting(true);

    const days = parseInt(daysUntilExpiry, 10) || 7;
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

    const result = await createBet({
      title: title.trim(),
      description: description.trim(),
      amount: betAmount,
      category,
      expiresAt,
      visibility,
      crewId: visibility === 'crew' ? crewId : null,
      stakeType,
      forfeit: stakeType === 'honor_stake' ? forfeit.trim() : null,
      kind,
      poolOptions: kind === 'pool' ? poolOptions : [],
      tip: kind === 'pool' ? tip : null,
    });

    setIsSubmitting(false);
    if ('error' in result) {
      showAlert('Wette nicht erstellt', result.error);
      return;
    }
    await loadUser(userId);
    if (result.inviteCode) {
      setCreatedCode(result.inviteCode);
    } else if (visibility === 'crew') {
      router.replace(`/bet/${result.id}` as Href);
    } else {
      showAlert('Wette erstellt! 🎯', 'Sie ist jetzt im öffentlichen Feed.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    }
  }, [title, description, amount, category, daysUntilExpiry, visibility, crewId, stakeType, forfeit, kind, options, tipIndex, userId, user, createBet, loadUser, router]);

  const quickAmounts = [10, 25, 50, 100, 250];

  if (createdCode) {
    return (
      <View style={[styles.container, styles.done]}>
        <Stack.Screen options={{ title: 'Wette erstellt' }} />
        <Text style={styles.doneTitle}>Deine private Wette steht 🔒</Text>
        <Text style={styles.doneSub}>Nur wer den Code hat, kann sie sehen und annehmen.</Text>
        <InviteCodeCard code={createdCode} message={`Ich fordere dich heraus: „${title.trim()}“ 🎯\n\nÖffne ZestBet → Wetten → Code eingeben: ${createdCode}`} />
        <Button title="Fertig" onPress={() => router.back()} variant="outline" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Neue Wette' }} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.toggle}>
            {([
              ['private', '🔒 Privat', 'nur mit Code'],
              ['crew', '👥 Crew', 'nur deine Crew'],
              ['public', '🌍 Öffentlich', 'für alle'],
            ] as const).map(([key, label, hint]) => (
              <TouchableOpacity
                key={key}
                style={[styles.toggleOption, visibility === key && styles.toggleOptionActive]}
                onPress={() => setVisibility(key)}
                accessibilityRole="button"
                accessibilityState={{ selected: visibility === key }}
                testID={`visibility-${key}`}
              >
                <Text style={[styles.toggleLabel, visibility === key && styles.toggleLabelActive]}>{label}</Text>
                <Text style={[styles.toggleHint, visibility === key && styles.toggleLabelActive]}>{hint}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {visibility === 'crew' && (
            <>
              <Text style={styles.sectionTitle}>Deine Crew</Text>
              {crews.length === 0 ? (
                <Text style={styles.toggleHint}>
                  {crewsLoaded ? 'Du bist noch in keiner Crew. Gründe eine unter Wetten → Crews.' : 'Crews werden geladen…'}
                </Text>
              ) : (
                <View style={styles.categoriesGrid}>
                  {crews.map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.categoryChip, crewId === c.id && styles.categoryChipActive]}
                      onPress={() => setSelectedCrewId(c.id)}
                      accessibilityState={{ selected: crewId === c.id }}
                    >
                      <Text style={[styles.categoryLabel, crewId === c.id && styles.categoryLabelActive]}>{c.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          )}

          {visibility === 'crew' && (
            <>
              <Text style={styles.sectionTitle}>Art</Text>
              <View style={styles.toggle}>
                {([[false, '⚔️ 1 gegen 1', 'ein Gegner'], [true, '🏆 Gruppentopf', 'alle tippen']] as const).map(([pool, label, hint]) => (
                  <TouchableOpacity
                    key={label}
                    style={[styles.toggleOption, wantsPool === pool && styles.toggleOptionActive]}
                    onPress={() => setWantsPool(pool)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: wantsPool === pool }}
                  >
                    <Text style={[styles.toggleLabel, wantsPool === pool && styles.toggleLabelActive]}>{label}</Text>
                    <Text style={[styles.toggleHint, wantsPool === pool && styles.toggleLabelActive]}>{hint}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          <Text style={styles.sectionTitle}>Kategorie</Text>
          <View style={styles.categoriesGrid}>
            {betCategories.map((cat) => (
              <TouchableOpacity
                key={cat.key}
                style={[styles.categoryChip, category === cat.key && styles.categoryChipActive]}
                onPress={() => setCategory(cat.key as BetCategory)}
              >
                <Text style={styles.categoryEmoji}>{cat.icon}</Text>
                <Text style={[styles.categoryLabel, category === cat.key && styles.categoryLabelActive]}>{cat.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.sectionTitle}>Titel</Text>
          <TextInput
            style={styles.input}
            placeholder="z.B. Wer gewinnt das Spiel?"
            placeholderTextColor={colors.textMuted}
            value={title}
            onChangeText={setTitle}
            maxLength={80}
            testID="bet-title"
          />

          <Text style={styles.sectionTitle}>Beschreibung</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Beschreibe deine Wette..."
            placeholderTextColor={colors.textMuted}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={3}
            maxLength={300}
            testID="bet-description"
          />

          {kind === 'pool' && (
            <>
              <Text style={styles.sectionTitle}>Tipps zur Auswahl (dein Tipp: Kreis antippen)</Text>
              <View style={styles.optionList}>
                {options.map((option, i) => (
                  <View key={i} style={styles.optionRow}>
                    <TouchableOpacity
                      style={[styles.radio, tipIndex === i && styles.radioActive]}
                      onPress={() => setTipIndex(i)}
                      hitSlop={10}
                      accessibilityRole="radio"
                      accessibilityLabel={`Mein Tipp: Option ${i + 1}`}
                      accessibilityState={{ selected: tipIndex === i }}
                    />
                    <TextInput
                      style={[styles.input, styles.optionInput]}
                      placeholder={i === 0 ? 'z.B. Deutschland' : i === 1 ? 'z.B. Türkei' : `Tipp ${i + 1}`}
                      placeholderTextColor={colors.textMuted}
                      value={option}
                      onChangeText={(text) => setOptions((prev) => prev.map((o, j) => (j === i ? text : o)))}
                      maxLength={40}
                    />
                  </View>
                ))}
                {options.length < 6 && (
                  <TouchableOpacity onPress={() => setOptions((prev) => [...prev, ''])} accessibilityRole="button">
                    <Text style={styles.addOption}>+ Weiterer Tipp</Text>
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}

          <Text style={styles.sectionTitle}>Einsatz</Text>
          <View style={styles.toggle}>
            {([['coins', '🪙 Coins'], ['honor', '🤝 Şeref'], ['honor_stake', '☕ Şeref + Einsatz']] as const).map(([key, label]) => (
              <TouchableOpacity
                key={key}
                style={[styles.toggleOption, stakeType === key && styles.toggleOptionActive]}
                onPress={() => setStakeType(key)}
                accessibilityRole="button"
                accessibilityState={{ selected: stakeType === key }}
                testID={`stake-${key}`}
              >
                <Text style={[styles.stakeLabel, stakeType === key && styles.toggleLabelActive]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {stakeType === 'honor' && (
            <Text style={styles.stakeHint}>Ehrensache: keine Coins. Der Sieg zählt fürs Crew-Ranking.</Text>
          )}

          {stakeType === 'honor_stake' && (
            <>
              <View style={styles.quickAmounts}>
                {['Kaffee', 'Döner', 'Energy'].map((item) => (
                  <TouchableOpacity
                    key={item}
                    style={[styles.quickChip, forfeit === item && styles.quickChipActive]}
                    onPress={() => setForfeit(item)}
                  >
                    <Text style={[styles.quickText, forfeit === item && styles.quickTextActive]}>{item}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={[styles.input, styles.forfeitInput]}
                placeholder="Oder eigener Einsatz, z.B. Pizza"
                placeholderTextColor={colors.textMuted}
                value={forfeit}
                onChangeText={setForfeit}
                maxLength={60}
                testID="bet-forfeit"
              />
              <Text style={styles.stakeHint}>Der Verlierer schuldet das dem Gewinner, bis dieser „Eingelöst“ tippt.</Text>
            </>
          )}

          {stakeType === 'coins' && (
          <>
          <View style={styles.amountSection}>
            <TextInput
              style={[styles.input, styles.amountInput]}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              value={amount}
              onChangeText={setAmount}
              keyboardType="number-pad"
              testID="bet-amount"
            />
            <TouchableOpacity onPress={() => setShowTopUp(true)} accessibilityRole="button">
              <Text style={styles.balanceHint}>Guthaben: {user?.zestCoins ?? 0} 🪙 · <Text style={{ color: colors.primary, fontWeight: '700' }}>Aufladen</Text></Text>
            </TouchableOpacity>
          </View>

          <View style={styles.quickAmounts}>
            {quickAmounts.map((qa) => (
              <TouchableOpacity
                key={qa}
                style={[styles.quickChip, amount === String(qa) && styles.quickChipActive]}
                onPress={() => setAmount(String(qa))}
              >
                <Text style={[styles.quickText, amount === String(qa) && styles.quickTextActive]}>{qa}</Text>
              </TouchableOpacity>
            ))}
          </View>

          </>
          )}

          <Text style={styles.sectionTitle}>Laufzeit (Tage)</Text>
          <View style={styles.quickAmounts}>
            {['1', '3', '7', '14', '30'].map((d) => (
              <TouchableOpacity
                key={d}
                style={[styles.quickChip, daysUntilExpiry === d && styles.quickChipActive]}
                onPress={() => setDaysUntilExpiry(d)}
              >
                <Text style={[styles.quickText, daysUntilExpiry === d && styles.quickTextActive]}>{d}d</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.submitSpacer} />

          <Button
            title="Wette erstellen"
            onPress={handleCreate}
            loading={isSubmitting}
            size="large"
            testID="bet-submit"
          />
        </ScrollView>
      </KeyboardAvoidingView>
      <TopUpModal visible={showTopUp} onClose={() => setShowTopUp(false)} missing={Math.max(0, (parseInt(amount, 10) || 0) - (user?.zestCoins ?? 0))} />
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
  toggle: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toggleOption: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, gap: 2 },
  toggleOptionActive: { backgroundColor: colors.primary },
  toggleLabel: { color: colors.text, fontSize: 15, fontWeight: '700' },
  toggleHint: { color: colors.textSecondary, fontSize: 11 },
  toggleLabelActive: { color: '#000' },
  done: { padding: 16, gap: 16, justifyContent: 'center' },
  doneTitle: { color: colors.text, fontSize: 22, fontWeight: '900', textAlign: 'center' },
  doneSub: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
  scroll: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    paddingTop: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: colors.textSecondary,
    marginBottom: 10,
    marginTop: 20,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  categoriesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryChipActive: {
    backgroundColor: colors.primary + '20',
    borderColor: colors.primary,
  },
  categoryEmoji: {
    fontSize: 16,
  },
  categoryLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  categoryLabelActive: {
    color: colors.primary,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top' as const,
  },
  amountSection: {
    gap: 6,
  },
  amountInput: {
    fontSize: 24,
    fontWeight: '700' as const,
    textAlign: 'center' as const,
  },
  balanceHint: {
    textAlign: 'center' as const,
    color: colors.textMuted,
    fontSize: 12,
  },
  quickAmounts: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  quickChip: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  quickText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600' as const,
  },
  quickTextActive: {
    color: '#000',
  },
  submitSpacer: { height: 24 },
  stakeLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
  stakeHint: { color: colors.textSecondary, fontSize: 13, marginTop: 10, marginBottom: 10 },
  forfeitInput: { marginTop: 10 },
  optionList: { gap: 10 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  optionInput: { flex: 1 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.textMuted },
  radioActive: { borderColor: colors.primary, borderWidth: 8 },
  addOption: { color: colors.primary, fontSize: 14, fontWeight: '700', paddingVertical: 6 },
});
