import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, TextInput, Keyboard } from 'react-native';
import { useRouter, useLocalSearchParams, Href } from 'expo-router';
import { Plus, Filter } from 'lucide-react-native';
import colors from '@/constants/colors';
import { useBetStore } from '@/store/betStore';
import { useAuthStore } from '@/store/authStore';
import BetCard from '@/components/BetCard';
import CrewsPanel from '@/components/CrewsPanel';
import { Bet } from '@/types';
import { isBetExpired, isParticipant } from '@/utils/helpers';
import { showAlert } from '@/utils/alert';
import { useCrewStore } from '@/store/crewStore';
import { detectCode } from '@/utils/codes';

type FilterType = 'all' | 'mine' | 'pending' | 'active' | 'completed';

const FILTERS: { key: FilterType; label: string }[] = [
  { key: 'all', label: 'Alle' },
  { key: 'mine', label: 'Meine' },
  { key: 'pending', label: 'Offen' },
  { key: 'active', label: 'Aktiv' },
  { key: 'completed', label: 'Fertig' },
];

export default function BetsScreen() {
  const router = useRouter();
  const { bets, fetchBets, findByCode, isLoading } = useBetStore();
  const joinCrew = useCrewStore((s) => s.joinCrew);
  const [section, setSection] = useState<'bets' | 'crews'>('bets');
  const { section: requested, filter: requestedFilter } = useLocalSearchParams<{ section?: string; filter?: string }>();
  const [code, setCode] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const { userId } = useAuthStore();
  const [filter, setFilter] = useState<FilterType>('all');

  useEffect(() => {
    fetchBets();
  }, [fetchBets]);

  useEffect(() => {
    if (requested !== 'crews') return;
    setSection('crews');
    // Zurücksetzen, damit ein erneuter Tipp auf die Home-Kachel wieder wirkt
    router.setParams({ section: undefined });
  }, [requested, router]);

  useEffect(() => {
    if (requestedFilter !== 'mine') return;
    setSection('bets');
    setFilter('mine');
    router.setParams({ filter: undefined });
  }, [requestedFilter, router]);

  const onRefresh = useCallback(() => {
    fetchBets();
  }, [fetchBets]);

  const openCode = useCallback(async () => {
    if (!code.trim() || isSearching) return;
    Keyboard.dismiss();
    const detected = detectCode(code);
    if (detected.kind === 'invalid') {
      showAlert('Code', 'Das ist kein gültiger Wett- oder Crew-Code.');
      return;
    }
    setIsSearching(true);
    if (detected.kind === 'crew') {
      const joined = await joinCrew(detected.code);
      setIsSearching(false);
      if ('error' in joined) {
        showAlert('Beitreten nicht möglich', joined.error);
        return;
      }
      setCode('');
      router.push(`/crew/${joined.crewId}` as Href);
      return;
    }
    const result = await findByCode(detected.code);
    setIsSearching(false);
    if ('error' in result) {
      showAlert('Code', result.error);
      return;
    }
    setCode('');
    router.push(`/bet/${result.betId}` as Href);
  }, [code, isSearching, findByCode, joinCrew, router]);

  const filteredBets = bets.filter((bet) => {
    switch (filter) {
      case 'mine':
        return isParticipant(bet, userId);
      case 'pending':
        return bet.status === 'pending' && !isBetExpired(bet);
      case 'active':
        return bet.status === 'active' || bet.status === 'waiting_result' || bet.status === 'disputed';
      case 'completed':
        return bet.status === 'completed';
      default:
        return true;
    }
  });

  const renderBet = useCallback(({ item }: { item: Bet }) => (
    <BetCard bet={item} onPress={() => router.push(`/bet/${item.id}` as Href)} />
  ), [router]);

  const renderHeader = useCallback(() => (
    <View style={styles.filtersContainer}>
      {FILTERS.map((f) => (
        <TouchableOpacity
          key={f.key}
          style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
          onPress={() => setFilter(f.key)}
          activeOpacity={0.7}
        >
          <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>{f.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  ), [filter]);

  const renderEmpty = useCallback(() => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyEmoji}>🎯</Text>
      <Text style={styles.emptyTitle}>Keine Wetten gefunden</Text>
      <Text style={styles.emptySub}>Erstelle eine neue Wette oder ändere den Filter.</Text>
    </View>
  ), []);

  return (
    <View style={styles.container}>
      <View style={styles.segment}>
        {([['bets', 'Wetten'], ['crews', 'Crews']] as const).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.segmentOption, section === key && styles.segmentOptionActive]}
            onPress={() => setSection(key)}
            accessibilityRole="button"
            accessibilityState={{ selected: section === key }}
            testID={`section-${key}`}
          >
            <Text style={[styles.segmentText, section === key && styles.segmentTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {section === 'crews' ? <CrewsPanel /> : (
      <>
      <View style={styles.codeRow}>
        <TextInput
          style={styles.codeInput}
          placeholder="Wett- oder Crew-Code"
          placeholderTextColor={colors.textMuted}
          value={code}
          onChangeText={setCode}
          onSubmitEditing={openCode}
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="go"
          maxLength={14}
          testID="code-input"
        />
        <TouchableOpacity
          style={[styles.codeButton, (!code.trim() || isSearching) && styles.codeButtonDisabled]}
          onPress={openCode}
          disabled={!code.trim() || isSearching}
          accessibilityRole="button"
          testID="code-submit"
        >
          <Text style={styles.codeButtonText}>{isSearching ? '…' : 'Öffnen'}</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        keyboardShouldPersistTaps="handled"
        data={filteredBets}
        renderItem={renderBet}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/propose-bet' as Href)}
        activeOpacity={0.8}
        testID="create-bet-fab"
      >
        <Plus size={24} color="#000" />
      </TouchableOpacity>
      </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  segment: { flexDirection: 'row', gap: 4, marginHorizontal: 16, marginTop: 12, padding: 4, borderRadius: 14, backgroundColor: colors.surface },
  segmentOption: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 10 },
  segmentOptionActive: { backgroundColor: colors.surfaceLight },
  segmentText: { color: colors.textSecondary, fontSize: 14, fontWeight: '700' },
  segmentTextActive: { color: colors.primary },
  codeRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  codeInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  codeButton: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 18, justifyContent: 'center' },
  codeButtonDisabled: { opacity: 0.4 },
  codeButtonText: { color: '#000', fontWeight: '700', fontSize: 14 },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  filtersContainer: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 12,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  filterTextActive: {
    color: '#000',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 80,
    gap: 8,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: colors.text,
  },
  emptySub: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center' as const,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
});
