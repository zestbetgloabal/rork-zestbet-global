import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, ActivityIndicator, RefreshControl, TouchableOpacity } from 'react-native';
import { Stack, useLocalSearchParams, useRouter, Href } from 'expo-router';
import colors from '@/constants/colors';
import Button from '@/components/Button';
import BetCard from '@/components/BetCard';
import InviteCodeCard from '@/components/InviteCodeCard';
import { useBetStore } from '@/store/betStore';
import { useCrewStore } from '@/store/crewStore';
import { useAuthStore } from '@/store/authStore';
import { showAlert } from '@/utils/alert';
import HonorDebts from '@/components/HonorDebts';
import ModerationModal, { ModerationTarget } from '@/components/ModerationModal';
import { crewAdmin, needsMyDecision } from '@/utils/helpers';
import { CrewMember, CrewRankingEntry } from '@/types';

export default function CrewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { userId } = useAuthStore();
  const { crews, hasLoaded, isLoading, fetchCrews, leaveCrew, removeMember, regenerateCode, fetchRanking } = useCrewStore();
  const [moderation, setModeration] = useState<ModerationTarget | null>(null);
  const [thisMonth, setThisMonth] = useState(true);
  const [ranking, setRanking] = useState<CrewRankingEntry[] | null>(null);
  const { bets, debts, fetchBets } = useBetStore();
  const crew = crews.find((c) => c.id === id);
  const crewBets = bets.filter((b) => b.crewId === id);

  const refresh = useCallback(() => {
    fetchCrews();
    fetchBets();
  }, [fetchCrews, fetchBets]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Neu laden, wenn sich Wetten oder Mitglieder ändern
  const memberCount = crew?.members.length;
  useEffect(() => {
    if (!id) return;
    let active = true;
    fetchRanking(id, thisMonth).then((rows) => {
      if (active) setRanking(rows);
    });
    return () => {
      active = false;
    };
  }, [id, thisMonth, bets, memberCount, fetchRanking]);

  const confirmRemove = useCallback((member: CrewMember) => {
    if (!crew) return;
    showAlert(`${member.username} entfernen?`, 'Offene Wetten ohne Gegner werden storniert. Zum Wiederkommen braucht es den Crew-Code – erneuere ihn, wenn das nicht gehen soll.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Entfernen',
        style: 'destructive',
        onPress: async () => {
          const error = await removeMember(crew.id, member.id);
          if (error) showAlert('Fehler', error);
          else await fetchBets();
        },
      },
    ]);
  }, [crew, removeMember, fetchBets]);

  const confirmNewCode = useCallback(() => {
    if (!crew) return;
    showAlert('Neuen Code erzeugen?', 'Der alte Crew-Code funktioniert danach nicht mehr.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Erneuern',
        onPress: async () => {
          const error = await regenerateCode(crew.id);
          if (error) showAlert('Fehler', error);
        },
      },
    ]);
  }, [crew, regenerateCode]);

  const confirmLeave = useCallback(() => {
    if (!crew) return;
    showAlert('Crew verlassen?', 'Du siehst dann keine offenen Wetten dieser Crew mehr. Wetten, an denen du teilnimmst, bleiben.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Verlassen',
        style: 'destructive',
        onPress: async () => {
          const error = await leaveCrew(crew.id);
          if (error) {
            showAlert('Fehler', error);
            return;
          }
          await fetchBets();
          router.back();
        },
      },
    ]);
  }, [crew, leaveCrew, fetchBets, router]);

  if (!crew) {
    return (
      <View style={[styles.container, styles.center]}>
        <Stack.Screen options={{ title: 'Crew' }} />
        {hasLoaded && !isLoading ? <Text style={styles.muted}>Crew nicht gefunden</Text> : <ActivityIndicator color={colors.primary} />}
      </View>
    );
  }

  const isAdmin = crewAdmin(crew) === userId;
  const dueBets = crewBets.filter((b) => needsMyDecision(b, userId, crews));
  const crewDebts = debts.filter((d) => d.crewId === crew.id);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: crew.name }} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refresh} tintColor={colors.primary} />}
      >
        <Button title="Wette in dieser Crew" size="large" onPress={() => router.push(`/propose-bet?crewId=${crew.id}` as Href)} />

        {dueBets.length > 0 && (
          <View>
            <Text style={[styles.heading, styles.due]}>⚖️ Deine Entscheidung fehlt</Text>
            {dueBets.map((bet) => (
              <BetCard key={bet.id} bet={bet} compact onPress={() => router.push(`/bet/${bet.id}` as Href)} />
            ))}
          </View>
        )}

        <HonorDebts debts={crewDebts} title="Offene Şeref-Schulden" />

        <Text style={styles.heading}>Rangliste</Text>
        <View style={styles.segment}>
          {([[true, 'Dieser Monat'], [false, 'Gesamt']] as const).map(([month, label]) => (
            <TouchableOpacity
              key={label}
              style={[styles.segmentOption, thisMonth === month && styles.segmentActive]}
              onPress={() => setThisMonth(month)}
              accessibilityRole="button"
              accessibilityState={{ selected: thisMonth === month }}
            >
              <Text style={[styles.segmentText, thisMonth === month && styles.segmentTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {ranking === null ? (
          <Text style={styles.muted}>Rangliste wird geladen…</Text>
        ) : (
          <View style={styles.list}>
            {ranking.map((r, i) => (
              <View key={r.userId} style={styles.member}>
                <Text style={styles.rank}>{i + 1}</Text>
                <Image source={{ uri: r.avatar }} style={styles.avatar} />
                <Text style={styles.memberName} numberOfLines={1}>{r.username}{r.userId === userId ? ' (du)' : ''}</Text>
                <Text style={styles.stat}>🏆 {r.wins}</Text>
                <Text style={styles.stat}>🤝 {r.honorWins}</Text>
                <Text style={[styles.stat, styles.coins]}>{r.netCoins > 0 ? '+' : ''}{r.netCoins} 🪙</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={styles.heading}>Wetten</Text>
        {crewBets.length === 0 ? (
          <Text style={styles.muted}>Noch keine Wetten. Fordere deine Crew heraus!</Text>
        ) : (
          <View>
            {crewBets.map((bet) => (
              <BetCard key={bet.id} bet={bet} compact onPress={() => router.push(`/bet/${bet.id}` as Href)} />
            ))}
          </View>
        )}

        <Text style={styles.heading}>Mitglieder ({crew.members.length})</Text>
        <View style={styles.list}>
          {crew.members.map((m) => (
            <View key={m.id} style={styles.member}>
              <Image source={{ uri: m.avatar }} style={styles.avatar} />
              <Text style={styles.memberName} numberOfLines={1}>{m.username}{m.id === userId ? ' (du)' : ''}</Text>
              {m.id !== userId && (
                <TouchableOpacity
                  onPress={() => setModeration({ userId: m.id, username: m.username })}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`${m.username} melden oder blockieren`}
                >
                  <Text style={styles.flag}>⚑</Text>
                </TouchableOpacity>
              )}
              {m.id === crew.creatorId && <Text style={styles.badge}>ADMIN</Text>}
              {isAdmin && m.id !== userId && (
                <TouchableOpacity onPress={() => confirmRemove(m)} hitSlop={10} accessibilityRole="button">
                  <Text style={styles.remove}>Entfernen</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>

        <InviteCodeCard
          code={crew.inviteCode}
          label="Crew-Code – damit kann jeder beitreten"
          message={`Komm in meine Crew „${crew.name}“ 👥\n\nÖffne ZestBet → Wetten → Crews und gib den Code ein: ${crew.inviteCode}`}
        />
        {isAdmin && <Button title="Neuen Crew-Code erzeugen" variant="outline" onPress={confirmNewCode} />}
        <Button title="Crew verlassen" variant="ghost" onPress={confirmLeave} />
      </ScrollView>
      <ModerationModal target={moderation} onClose={() => setModeration(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { justifyContent: 'center', alignItems: 'center' },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  heading: { color: colors.textSecondary, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 12 },
  muted: { color: colors.textSecondary, fontSize: 14 },
  list: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 12 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceLight },
  memberName: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' },
  due: { marginBottom: 10 },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: colors.surface },
  segmentOption: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 10 },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { color: colors.textSecondary, fontSize: 14, fontWeight: '700' },
  segmentTextActive: { color: '#000' },
  rank: { width: 18, color: colors.textSecondary, fontSize: 14, fontWeight: '800' },
  stat: { color: colors.text, fontSize: 13, fontWeight: '700' },
  coins: { minWidth: 56, textAlign: 'right' },
  remove: { color: colors.error, fontSize: 13, fontWeight: '700' },
  flag: { color: colors.textMuted, fontSize: 18, paddingHorizontal: 4 },
  badge: { color: colors.primary, fontSize: 10, fontWeight: '800' },
});
