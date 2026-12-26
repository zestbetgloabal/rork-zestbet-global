import React, { useEffect, useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, TouchableOpacity } from 'react-native';
import colors from '@/constants/colors';
import { useLeaderboardStore } from '@/store/leaderboardStore';
import { useAuthStore } from '@/store/authStore';
import LeaderboardItem from '@/components/LeaderboardItem';
import { LeaderboardEntry } from '@/types';
import { useSettingsStore } from '@/store/settingsStore';
import ModerationModal, { ModerationTarget } from '@/components/ModerationModal';

export default function RankingScreen() {
  const { entries, isLoading, fetchLeaderboard } = useLeaderboardStore();
  const { userId } = useAuthStore();
  const blocked = useSettingsStore((s) => s.blocked);
  const [moderation, setModeration] = useState<ModerationTarget | null>(null);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const onRefresh = useCallback(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const renderItem = useCallback(({ item }: { item: LeaderboardEntry }) => (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={item.userId === userId}
      onLongPress={() => setModeration({ userId: item.userId, username: item.username })}
    >
      <LeaderboardItem entry={item} isCurrentUser={item.userId === userId} />
    </TouchableOpacity>
  ), [userId]);

  const renderHeader = useCallback(() => (
    <View style={styles.headerSection}>
      <Text style={styles.info}>Alle Spieler nach Siegen · 🤝 = Şeref-Siege{'\n'}Lange drücken zum Melden oder Blockieren</Text>
    </View>
  ), []);

  const renderEmpty = useCallback(() => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyEmoji}>🏆</Text>
      <Text style={styles.emptyTitle}>Noch keine Rangliste</Text>
      <Text style={styles.emptySub}>Starte Wetten um auf dem Leaderboard zu erscheinen!</Text>
    </View>
  ), []);

  return (
    <View style={styles.container}>
      <FlatList
        data={entries.filter((e) => !blocked.some((b) => b.id === e.userId))}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      />
      <ModerationModal target={moderation} onClose={() => setModeration(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  headerSection: {
    paddingVertical: 16,
    gap: 12,
  },
  info: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center' as const,
    marginBottom: 8,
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
});
